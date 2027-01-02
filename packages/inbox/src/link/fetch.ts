import { lookup } from "node:dns/promises";
import { once } from "node:events";
import { type IncomingMessage, request } from "node:http";
import { connect, isIP, type Socket } from "node:net";
import { PassThrough, type Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { StringDecoder } from "node:string_decoder";
import { connect as connectTls } from "node:tls";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { MontiError } from "@monti-cms/core";
import type { InboxLink } from "../types";
import { hostOf, isHttpUrl, publicAddressOf, type Resolve, targetOf } from "./guard";
import { createHeadParser, type Metadata } from "./parse";

/** 따라가는 리다이렉트의 최대 횟수. */
const MAX_REDIRECTS = 3;

/** DNS 조회부터 모든 리다이렉트와 본문 읽기까지 합친 제한 시간. */
const TOTAL_TIMEOUT_MS = 5000;

/** 압축을 푼 `<head>` 읽기의 최대 바이트 수(2 MiB). */
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const HEAD_DONE = Symbol("head-done");

const REQUEST_HEADERS = {
	accept: "text/html,application/xhtml+xml",
	"accept-encoding": "gzip, deflate, br",
	"user-agent": "Mozilla/5.0 (compatible; MontiInbox)",
};

/** 읽을 수 있는 `Content-Encoding`과 그 해제 스트림. */
const DECODERS = new Map<string, () => Transform>([
	["identity", () => new PassThrough()],
	["gzip", createGunzip],
	["deflate", createInflate],
	["br", createBrotliDecompress],
]);

const XHTML = "application/xhtml+xml";

/**
 * 링크 조회가 쓰는 네트워크: 이름을 IP로 바꾸고, 검증된 IP로 TCP 연결을 연다. IP 검증·TLS·HTTP는 그 위에서 이 파일이 맡으므로
 * 네트워크를 바꿔 넣는 테스트도 같은 방어를 거친다.
 */
export interface Network {
	resolve: Resolve;
	connect: (address: string, port: number) => Socket;
}

async function systemResolve(hostname: string): Promise<string[]> {
	return (await lookup(hostname, { all: true })).map(({ address }) => address);
}

function systemConnect(address: string, port: number): Socket {
	return connect({ host: address, port });
}

/** 운영체제의 DNS와 TCP. `inbox.fetchLink`는 언제나 이것을 쓴다. */
export const systemNetwork: Network = { resolve: systemResolve, connect: systemConnect };

/** 검증된 `address`로 여는 연결. `https:`면 원래 호스트의 이름으로 SNI를 보내고 인증서를 검증한다. */
function openSocket(url: URL, address: string, network: Network): Socket {
	const secure = url.protocol === "https:";
	const socket = network.connect(address, Number(url.port) || (secure ? 443 : 80));
	if (!secure) return socket;
	const host = hostOf(url);
	// SNI에는 IP를 담을 수 없다(RFC 6066): 호스트가 IP면 비우고, 인증서는 `host`로 확인한다.
	return connectTls({ socket, host, servername: isIP(host) === 0 ? host : "", rejectUnauthorized: true });
}

/** `url` 한 홉을 요청한다. DNS는 여기서 한 번만 조회하고, 검증한 그 IP로만 연결한다. */
async function requestHop(url: URL, network: Network, signal: AbortSignal): Promise<IncomingMessage> {
	const address = await publicAddressOf(url, network.resolve);
	signal.throwIfAborted();
	const { promise, resolve, reject } = Promise.withResolvers<IncomingMessage>();
	const createConnection = () => openSocket(url, address, network);
	const headers = { ...REQUEST_HEADERS, host: url.host };
	request({ path: `${url.pathname}${url.search}`, headers, createConnection, signal })
		.on("response", resolve)
		.on("error", reject)
		.end();
	return promise;
}

/** `start`에서 리다이렉트를 따라가 닿은 마지막 주소와 그 성공 응답. 홉마다 주소와 IP를 다시 검증한다. */
async function follow(start: string, network: Network, signal: AbortSignal) {
	let url = targetOf(start);
	for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
		const response = await requestHop(url, network, signal);
		const { statusCode = 500, headers } = response;
		if (statusCode >= 200 && statusCode < 300) return { url, response };
		response.destroy();
		if (statusCode < 300 || statusCode >= 400 || headers.location === undefined) throw new Error("실패한 응답이다");
		url = targetOf(headers.location, url);
	}
	throw new Error("리다이렉트가 너무 많다");
}

/** 압축을 풀며 `<head>`만 스트리밍 파싱한다. `</head>`가 끝나면 즉시 중단하고, 2 MiB 안에 끝나지 않으면 던진다. */
async function readMetadata(response: IncomingMessage, xmlMode: boolean, signal: AbortSignal): Promise<Metadata> {
	const encoding = response.headers["content-encoding"] ?? "identity";
	const createDecoder = DECODERS.get(encoding.toLowerCase());
	if (createDecoder === undefined) {
		response.destroy();
		throw new Error("모르는 압축 방식이다");
	}
	const head = createHeadParser(xmlMode);
	const utf8 = new StringDecoder("utf8");
	let size = 0;
	async function collect(source: AsyncIterable<Buffer>): Promise<void> {
		for await (const chunk of source) {
			const remaining = MAX_BODY_BYTES - size;
			const overflow = chunk.length > remaining;
			const slice = overflow ? chunk.subarray(0, remaining) : chunk;
			size += slice.length;
			head.write(utf8.write(slice));
			if (head.isDone()) throw HEAD_DONE;
			if (overflow) throw new Error("본문이 너무 크다");
		}
		head.write(utf8.end());
	}
	try {
		await pipeline(response, createDecoder(), collect, { signal });
	} catch (error) {
		// Node 버전에 따라 pipeline은 조기 종료 사유 대신 AbortError를 돌려준다.
		// 파서가 읽기를 그만두기로 했고 전체 제한 시간은 지나지 않은 경우만 성공이다.
		if (!head.isDone() || signal.aborted) throw error;
	}
	return head.end();
}

/** 최종 주소를 기준으로 절대 주소로 바꾼 이미지. 조각의 링크에 저장할 수 없는 주소면 버린다. */
function imageUrl(image: string | null, base: URL): string | null {
	if (image === null || !URL.canParse(image, base.href)) return null;
	const { href } = new URL(image, base);
	return isHttpUrl(href) ? href : null;
}

async function preview(start: string, network: Network, signal: AbortSignal): Promise<InboxLink> {
	const { url, response } = await follow(start, network, signal);
	const link = { url: url.href, title: null, description: null, image: null, site_name: url.hostname };
	const type = response.headers["content-type"]?.split(";")[0].trim().toLowerCase();
	if (type !== "text/html" && type !== XHTML) {
		response.destroy();
		return link;
	}
	const { image, site_name, ...texts } = await readMetadata(response, type === XHTML, signal);
	return { ...link, ...texts, image: imageUrl(image, url), site_name: site_name ?? link.site_name };
}

/** `signal`이 끝나면 거절된다. 중간에 멈출 수 없는 DNS 조회도 제한 시간에 포함하려고 전체 조회와 겨룬다. */
async function expiry(signal: AbortSignal): Promise<never> {
	await once(signal, "abort");
	throw signal.reason;
}

/**
 * 외부 페이지 `url`의 미리보기를 읽는다. 어떤 까닭으로 실패하든 같은 오류를 던져, 내부 IP·리다이렉트 주소·네트워크 오류의 내용이
 * 밖으로 나가지 않게 한다.
 */
export async function fetchPreview(url: string, network: Network): Promise<InboxLink> {
	const signal = AbortSignal.timeout(TOTAL_TIMEOUT_MS);
	try {
		return await Promise.race([preview(url, network, signal), expiry(signal)]);
	} catch {
		throw new MontiError("BAD_REQUEST", "링크 미리보기를 가져올 수 없다");
	}
}
