import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import type { RequestListener } from "node:http";
import { createServer } from "node:https";
import { type AddressInfo, connect } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { createSecureContext, getCACertificates, setDefaultCACertificates } from "node:tls";
import { promisify } from "node:util";
import type { Network } from "../providers/public-fetch";

/** 테스트 리졸버가 돌려주는 공개 IP. 커넥터가 로컬 서버로 돌리므로 실제로는 연결하지 않는다. */
export const PUBLIC_IP = "93.184.216.34";

/** `host`의 자체 서명 인증서로 응답하는 로컬 HTTPS 서버와, 어느 IP로 여는 연결이든 그 서버로 돌리는 네트워크. */
export interface TlsWeb {
	network: Network;
	/** 커넥터가 연결하려던 IP 묶음과 포트들, 순서대로. */
	connected: { addresses: string[]; port: number }[];
	/** 클라이언트가 보낸 TLS SNI들. */
	names: string[];
	/** `close`까지 이 서버의 인증서를 믿게 한다. */
	trust(): void;
	close(): Promise<void>;
}

/** `host` 이름의 자체 서명 인증서와 개인 키. 저장소에 키를 두지 않도록 부를 때마다 새로 만든다. */
async function selfSigned(host: string): Promise<{ key: Buffer; cert: Buffer }> {
	const dir = await mkdtemp(path.join(tmpdir(), "monti-ai-tls-"));
	const [key, cert] = ["key.pem", "cert.pem"].map((name) => path.join(dir, name));
	try {
		const args = ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", `/CN=${host}`];
		await promisify(execFile)("openssl", [...args, "-keyout", key, "-out", cert]);
		return { key: await readFile(key), cert: await readFile(cert) };
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

/** `listener`로 응답하는 `host`의 로컬 HTTPS 서버를 띄운다. */
export async function openTlsWeb(host: string, listener: RequestListener): Promise<TlsWeb> {
	const credentials = await selfSigned(host);
	const trusted = getCACertificates("default");
	const connected: TlsWeb["connected"] = [];
	const names: string[] = [];
	const server = createServer(
		{
			...credentials,
			SNICallback: (name, done) => {
				names.push(name);
				done(null, createSecureContext(credentials));
			},
		},
		listener,
	);
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	const { port: localPort } = server.address() as AddressInfo;
	const network: Network = {
		resolve: async () => [PUBLIC_IP],
		connect: (addresses, port) => {
			connected.push({ addresses, port });
			return connect(localPort, "127.0.0.1");
		},
	};
	async function close(): Promise<void> {
		setDefaultCACertificates(trusted);
		const closed = once(server, "close");
		server.close();
		server.closeAllConnections();
		await closed;
	}
	const trust = () => setDefaultCACertificates([...trusted, credentials.cert.toString()]);
	return { network, connected, names, trust, close };
}
