import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import {
	type Database,
	type Monti,
	type MontiConfig,
	migrateMonti,
	type Schema,
	type StorageAdapter,
	startMonti,
} from "@monti-cms/core";
import { createTestDatabase } from "@monti-cms/test-db";
import type { Kysely } from "kysely";
import { transfer } from "../plugin/plugin";

interface StoredObject {
	bytes: Uint8Array;
	mime: string;
}

interface LocalStorageServer {
	storage: StorageAdapter;
	objects: Map<string, StoredObject>;
	putCount: number;
	getCount: number;
	setGetHandler: (fn: ((req: IncomingMessage, res: ServerResponse, key: string) => boolean) | undefined) => void;
	setPutHandler: (fn: ((req: IncomingMessage, res: ServerResponse, key: string) => boolean) | undefined) => void;
	setUrlBuilder: (fn: ((key: string, baseUrl: string) => string) | undefined) => void;
	setTicketBuilder: (
		fn:
			| ((
					key: string,
					info: { mime: string; size: number },
					baseUrl: string,
			  ) => { url: string; headers: Record<string, string> })
			| undefined,
	) => void;
	close: () => Promise<void>;
}

/** 실제 `node:http` 서버 위에서 동작하는 로컬 `StorageAdapter` (mock 없음). */
async function createLocalStorage(): Promise<LocalStorageServer> {
	const objects = new Map<string, StoredObject>();
	let putCount = 0;
	let getCount = 0;
	let getHandler: ((req: IncomingMessage, res: ServerResponse, key: string) => boolean) | undefined;
	let putHandler: ((req: IncomingMessage, res: ServerResponse, key: string) => boolean) | undefined;
	let urlBuilder: ((key: string, baseUrl: string) => string) | undefined;
	let ticketBuilder:
		| ((
				key: string,
				info: { mime: string; size: number },
				baseUrl: string,
		  ) => { url: string; headers: Record<string, string> })
		| undefined;

	const server = createServer((req, res) => {
		const parsed = new URL(req.url ?? "/", "http://127.0.0.1");
		const key = decodeURIComponent(parsed.pathname.slice(1));
		if (req.method === "PUT") {
			putCount += 1;
			if (putHandler?.(req, res, key)) return;
			const chunks: Buffer[] = [];
			req.on("data", (chunk: Buffer) => chunks.push(chunk));
			req.on("end", () => {
				const bytes = new Uint8Array(Buffer.concat(chunks));
				const mime = String(req.headers["content-type"] ?? "application/octet-stream");
				objects.set(key, { bytes, mime });
				res.statusCode = 200;
				res.end();
			});
			return;
		}
		if (req.method === "GET") {
			getCount += 1;
			if (getHandler?.(req, res, key)) return;
			const found = objects.get(key);
			if (found === undefined) {
				res.statusCode = 404;
				res.end("not found");
				return;
			}
			res.statusCode = 200;
			res.setHeader("content-type", found.mime);
			res.end(found.bytes);
			return;
		}
		res.statusCode = 405;
		res.end();
	});

	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const port = (server.address() as AddressInfo).port;
	const baseUrl = `http://127.0.0.1:${port}`;

	const storage: StorageAdapter = {
		async ticket(key, info) {
			if (ticketBuilder !== undefined) return ticketBuilder(key, info, baseUrl);
			return { url: `${baseUrl}/${encodeURIComponent(key)}`, headers: { "content-type": info.mime } };
		},
		async stat(key) {
			const found = objects.get(key);
			return found === undefined ? null : { mime: found.mime, size: found.bytes.byteLength };
		},
		url(key) {
			return urlBuilder !== undefined ? urlBuilder(key, baseUrl) : `${baseUrl}/${encodeURIComponent(key)}`;
		},
		async remove(key) {
			objects.delete(key);
		},
	};

	return {
		storage,
		objects,
		get putCount() {
			return putCount;
		},
		get getCount() {
			return getCount;
		},
		setGetHandler: (fn) => {
			getHandler = fn;
		},
		setPutHandler: (fn) => {
			putHandler = fn;
		},
		setUrlBuilder: (fn) => {
			urlBuilder = fn;
		},
		setTicketBuilder: (fn) => {
			ticketBuilder = fn;
		},
		close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
	};
}

export interface TestSite {
	db: Kysely<Database>;
	monti: ReturnType<typeof startMonti>;
	schema: Schema;
	config: MontiConfig;
	storageServer?: LocalStorageServer;
	drop: () => Promise<void>;
}

/** 실제 PostgreSQL 테스트 DB + 선택 로컬 스토리지 + `transfer()` 플러그인 엔진을 만든다. */
export async function createTestSite(options: {
	schema: Schema;
	name?: string;
	withStorage?: boolean;
	withPlugin?: boolean;
	blocks?: MontiConfig["blocks"];
	extraPlugins?: MontiConfig["plugins"];
	secret?: string;
}): Promise<TestSite> {
	const testDb = await createTestDatabase<Database>("trf", 6);
	const { db } = testDb;
	const storageServer = options.withStorage === false ? undefined : await createLocalStorage();
	const config: MontiConfig = {
		name: options.name ?? "Test Site",
		dev: true,
		storage: storageServer?.storage,
		blocks: options.blocks,
		plugins: options.withPlugin === false ? [] : [transfer(), ...(options.extraPlugins ?? [])],
	};
	await migrateMonti({ db, schema: options.schema, config });
	const monti = startMonti({
		db,
		schema: options.schema,
		config,
		schemaFile: "/tmp/unused.schema.ts",
		configFile: "/tmp/unused.config.ts",
		secret: options.secret,
	});
	const drop = async () => {
		try {
			await storageServer?.close();
		} finally {
			await testDb.drop();
		}
	};
	return { db, monti, schema: options.schema, config, storageServer, drop };
}

/** 로컬 스토리지 서버를 통해 미디어 1건을 업로드·등록한다. */
export async function uploadAndCreateMedia(
	monti: ReturnType<typeof startMonti>,
	input: {
		filename: string;
		mime_type: string;
		bytes: Uint8Array;
		folder_id?: string | null;
		width?: number | null;
		height?: number | null;
	},
) {
	const ticket = await monti.media.startUpload({ mime_type: input.mime_type, size: input.bytes.byteLength });
	const res = await fetch(ticket.url, {
		method: "PUT",
		headers: ticket.headers,
		body: Uint8Array.from(input.bytes).buffer,
	});
	if (!res.ok) throw new Error(`upload failed: ${res.status}`);
	return monti.media.create({
		key: ticket.key,
		filename: input.filename,
		folder_id: input.folder_id ?? null,
		width: input.width ?? null,
		height: input.height ?? null,
	});
}

export function errorCodeOf(run: Promise<unknown>): Promise<string | null> {
	return run.then(
		() => null,
		(error: { code?: string }) => error.code ?? "UNKNOWN",
	);
}

/** 테스트에서 현재 작업본을 검토한 뒤 명시적인 발행 시각으로 발행한다. */
export async function publishFixture(monti: Monti, input: { id: string; locale: string; published_at: string }) {
	const draft = await monti.entries.get({ id: input.id, locale: input.locale, draft: true });
	return monti.entries.publish({
		...input,
		expected_updated_at: draft.updated_at.toISOString(),
		expected_published:
			draft.published_at === null || draft.published_updated_at === null
				? null
				: { updated_at: draft.published_updated_at.toISOString(), published_at: draft.published_at.toISOString() },
	});
}
