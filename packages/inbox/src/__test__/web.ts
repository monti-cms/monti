import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import http, { type RequestListener, type Server } from "node:http";
import https from "node:https";
import { type AddressInfo, connect } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { createSecureContext } from "node:tls";
import { promisify } from "node:util";
import type { Network } from "../link/fetch";

/** 테스트 리졸버가 돌려주는 공개 IP. 테스트 커넥터가 로컬 서버로 돌리므로 실제로는 연결하지 않는다. */
export const PUBLIC_IP = "93.184.216.34";
export const PUBLIC_IPV6 = "2606:4700:4700::1111";

/** 로컬 서버와, 어느 이름이든 공개 IP로 풀고 그 IP로 여는 연결을 로컬 서버로 돌리는 네트워크. */
export interface Web {
	network: Network;
	port: number;
	/** 커넥터가 연결하려던 IP와 포트들, 순서대로. */
	connected: string[];
	/** 서버가 받은 TCP 연결 수. */
	accepted: () => number;
	close: () => Promise<void>;
}

const publicResolver: Network["resolve"] = async () => [PUBLIC_IP];

/** `server`를 로컬에 띄운다. 커넥터는 요청한 IP를 기록하고 그 대신 이 서버로 연결한다. */
async function serve(server: Server, resolve: Network["resolve"]): Promise<Web> {
	const connected: string[] = [];
	let accepted = 0;
	server.on("connection", () => {
		accepted += 1;
	});
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	const { port } = server.address() as AddressInfo;
	const toServer: Network["connect"] = (address, requested) => {
		connected.push(`${address} ${requested}`);
		return connect(port, "127.0.0.1");
	};
	const close = async () => {
		const closed = once(server, "close");
		server.close();
		server.closeAllConnections();
		await closed;
	};
	return { network: { resolve, connect: toServer }, port, connected, accepted: () => accepted, close };
}

/** `listener`로 응답하는 로컬 HTTP 서버. */
export function openWeb(listener: RequestListener, resolve = publicResolver): Promise<Web> {
	return serve(http.createServer(listener), resolve);
}

/** `host` 이름의 자체 서명 인증서와 개인 키. 저장소에 키를 두지 않도록 부를 때마다 새로 만든다. */
async function selfSigned(host: string): Promise<{ key: Buffer; cert: Buffer }> {
	const dir = await mkdtemp(path.join(tmpdir(), "monti-inbox-tls-"));
	const [key, cert] = ["key.pem", "cert.pem"].map((name) => path.join(dir, name));
	try {
		const args = ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", `/CN=${host}`];
		await promisify(execFile)("openssl", [...args, "-keyout", key, "-out", cert]);
		return { key: await readFile(key), cert: await readFile(cert) };
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

/** `host`의 자체 서명 인증서로 응답하는 로컬 HTTPS 서버. `names`에는 클라이언트가 보낸 TLS SNI가 쌓인다. */
export async function openTlsWeb(host: string, listener: RequestListener): Promise<Web & { names: string[] }> {
	const credentials = await selfSigned(host);
	const names: string[] = [];
	const server = https.createServer(
		{
			...credentials,
			SNICallback: (name, done) => {
				names.push(name);
				done(null, createSecureContext(credentials));
			},
		},
		listener,
	);
	return { ...(await serve(server, publicResolver)), names };
}

/** `content`를 `text/html`로 돌려주는 응답. */
export function html(content: string): RequestListener {
	return (_request, response) => {
		response.setHeader("content-type", "text/html; charset=utf-8").end(content);
	};
}

/** `location`으로 보내는 `302` 응답. */
export function redirect(location: string): RequestListener {
	return (_request, response) => {
		response.writeHead(302, { location }).end();
	};
}

/** 요청 경로마다 응답을 고른다. 없는 경로는 `404`다. */
export function routes(byPath: Record<string, RequestListener>): RequestListener {
	return (request, response) => {
		const listener = byPath[new URL(request.url ?? "", "http://local").pathname];
		if (listener === undefined) response.writeHead(404).end();
		else listener(request, response);
	};
}
