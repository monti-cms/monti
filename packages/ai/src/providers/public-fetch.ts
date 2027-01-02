import { lookup } from "node:dns/promises";
import { once } from "node:events";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { connect, isIP, type LookupFunction, type Socket } from "node:net";
import { Readable } from "node:stream";
import { connect as connectTls } from "node:tls";
import { hostOf, publicAddressesOf, type Resolve } from "./guard";

/** DNS 조회부터 TLS 연결까지의 제한 시간. */
const CONNECT_TIMEOUT_MS = 10_000;

/** 본문을 담을 수 없는 응답 상태. */
const BODYLESS_STATUSES = [204, 205];

/**
 * 사용자가 적은 주소로 나가는 요청이 쓰는 네트워크: 이름을 IP로 바꾸고, 검증된 IP로 TCP 연결을 연다. IP 검증·TLS·HTTP는 그 위에서 이
 * 파일이 맡으므로 네트워크를 바꿔 넣는 테스트도 같은 방어를 거친다.
 */
export interface Network {
	resolve: Resolve;
	connect: (addresses: string[], port: number) => Socket;
}

async function systemResolve(hostname: string): Promise<string[]> {
	return (await lookup(hostname, { all: true })).map(({ address }) => address);
}

/** `addresses` 가운데 먼저 연결되는 IP로 연다. 이름 조회 자리에 검증한 IP들만 돌려주므로 DNS를 다시 묻지 않는다. */
function systemConnect(addresses: string[], port: number): Socket {
	const found = addresses.map((address) => ({ address, family: isIP(address) }));
	const verified: LookupFunction = (_hostname, _options, done) => done(null, found);
	return connect({ host: "verified.invalid", port, lookup: verified, autoSelectFamily: true });
}

const systemNetwork: Network = { resolve: systemResolve, connect: systemConnect };

/** `signal`이 끝나면 그 사유로 거절된다. 중간에 멈출 수 없는 DNS 조회와 겨룬다. */
async function expiry(signal: AbortSignal): Promise<never> {
	signal.throwIfAborted();
	await once(signal, "abort");
	throw signal.reason;
}

/** 기다리기를 그만둔 소켓이 뒤늦게 내는 오류를 받는다. 듣는 곳이 없는 `error` 이벤트는 서버 프로세스를 끝낸다. */
function ignoreLateError(): void {}

/** 검증된 `addresses`로 연 TLS 연결. 원래 호스트의 이름으로 SNI를 보내고 인증서를 검증한다. */
async function openSocket(url: URL, addresses: string[], network: Network, signal: AbortSignal): Promise<Socket> {
	const host = hostOf(url);
	const port = url.port === "" ? 443 : Number(url.port);
	const tcp = network.connect(addresses, port).on("error", ignoreLateError);
	try {
		await once(tcp, "connect", { signal });
		// SNI에는 IP를 담을 수 없다(RFC 6066): 호스트가 IP면 비우고, 인증서는 `host`로 확인한다.
		const servername = isIP(host) === 0 ? host : "";
		const tls = connectTls({ socket: tcp, host, servername, rejectUnauthorized: true });
		tls.on("error", ignoreLateError);
		await once(tls, "secureConnect", { signal });
		return tls;
	} catch (error) {
		tcp.destroy();
		throw error;
	}
}

/** `request`를 검증된 `addresses`로만 보내고 응답 머리가 오면 돌려준다. 본문은 도착하는 대로 흐른다. */
async function send(
	request: Request,
	signal: AbortSignal,
	addresses: string[],
	network: Network,
): Promise<IncomingMessage> {
	const url = new URL(request.url);
	const body = request.body === null ? undefined : Buffer.from(await request.arrayBuffer());
	const opening = AbortSignal.any([signal, AbortSignal.timeout(CONNECT_TIMEOUT_MS)]);
	const socket = await openSocket(url, addresses, network, opening);
	const { promise, resolve, reject } = Promise.withResolvers<IncomingMessage>();
	const headers = { ...Object.fromEntries(request.headers), host: url.host, "accept-encoding": "identity" };
	const path = `${url.pathname}${url.search}`;
	// 에이전트의 연결 풀을 거치지 않게 소켓을 직접 준다: 다른 호스트로 연 연결이 다시 쓰이지 않는다.
	function createConnection(): Socket {
		return socket;
	}
	httpRequest({ method: request.method, path, headers, createConnection, signal })
		.on("response", resolve)
		.on("error", reject)
		.end(body);
	return promise;
}

function responseOf(message: IncomingMessage): Response {
	const { statusCode = 500, headersDistinct } = message;
	if (statusCode >= 300 && statusCode < 400) {
		message.destroy();
		throw new Error("리다이렉트는 따라가지 않습니다");
	}
	const headers = new Headers();
	for (const [name, values] of Object.entries(headersDistinct)) {
		for (const value of values ?? []) headers.append(name, value);
	}
	if (BODYLESS_STATUSES.includes(statusCode)) {
		message.resume();
		return new Response(null, { status: statusCode, headers });
	}
	return new Response(Readable.toWeb(message) as ReadableStream<Uint8Array>, { status: statusCode, headers });
}

/**
 * 사용자가 적은 주소로만 쓰는 `fetch`. `https:`만 받고, 호스트가 가리키는 IP가 하나라도 공개 IP가 아니면 연결하기 전에 거절하며,
 * 검증한 그 IP로만 연결한다. 리다이렉트는 거절한다. 오류에는 내부 IP도 네트워크 오류의 내용도 담지 않는다.
 *
 * `fetch`를 주면 같은 검증을 마친 뒤 그것으로 보낸다(테스트가 쓴다).
 */
export function createPublicFetch(options: { fetch?: typeof fetch; network?: Network } = {}): typeof fetch {
	const network = options.network ?? systemNetwork;
	async function publicFetch(input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> {
		const request = new Request(input, init);
		const url = new URL(request.url);
		const signal = init?.signal ?? request.signal;
		if (url.protocol !== "https:") throw new Error("https 주소가 아닙니다");
		const resolving = AbortSignal.any([signal, AbortSignal.timeout(CONNECT_TIMEOUT_MS)]);
		const resolved = Promise.race([publicAddressesOf(url, network.resolve), expiry(resolving)]);
		const addresses = await resolved.catch(() => {
			signal.throwIfAborted();
			throw new Error("공개 인터넷의 API 주소가 아닙니다");
		});
		if (options.fetch !== undefined) return options.fetch(input, { ...init, redirect: "error" });
		const message = await send(request, signal, addresses, network).catch(() => {
			signal.throwIfAborted();
			// 전역 `fetch`의 연결 실패와 같은 모양이라 AI SDK가 같은 방식으로 다시 시도한다.
			throw new TypeError("fetch failed", { cause: new Error("API 서버에 연결하지 못했습니다") });
		});
		return responseOf(message);
	}
	return publicFetch as typeof fetch;
}
