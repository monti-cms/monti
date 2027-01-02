import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	defineRead,
	defineWrite,
	type Monti,
	type MontiConfig,
	migrateMonti,
	type Plugin,
	type Schema,
	startMonti,
} from "@monti-cms/core";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { createTestDatabase, publicationInput, publicationRows } from "./__test__/database";
import { createHttpClient, HttpClientError, type HttpFetch } from "./client";
import { createHttpHandler } from "./handler/handler";
import type { HttpHandler } from "./protocol/types";

const EMAIL = "admin@example.com";
const PASSWORD = "correct-password";

/** 제목과 조회수 필드를 가진 `posts` 컬렉션 스키마. */
const schema: Schema = {
	locales: ["ko"],
	collections: {
		posts: {
			fields: {
				title: { type: "text" },
				views: { type: "number" },
			},
		},
	},
};

/** 고유 액션 `tools.ping`을 추가하는 테스트용 플러그인. */
const toolsPlugin: Plugin = {
	name: "tools-plugin",
	operations: {
		tools: {
			get: defineRead({ input: z.object({}), run: async () => ({ singleton: true }) }),
			ping: defineWrite({
				input: z.object({ note: z.string() }),
				run: async (input) => ({ pong: input.note }),
			}),
		},
	},
};

interface ToolsClient {
	tools: {
		get: () => Promise<{ singleton: boolean }>;
		ping: (input: { note: string }) => Promise<{ pong: string }>;
	};
}

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** `createHttpHandler`를 호출하며 `set-cookie`를 다음 요청의 `cookie`에 싣는 메모리 `fetch`. */
function memoryFetch(handler: HttpHandler): HttpFetch {
	let cookie = "";
	return async (input, init) => {
		const url = String(input);
		const fullUrl = url.startsWith("http") ? url : `http://localhost${url}`;
		const headers = new Headers(init?.headers);
		if (cookie !== "") headers.set("cookie", cookie);
		const response = await handler(new Request(fullUrl, { method: init?.method, headers, body: init?.body }));
		const setCookie = response.headers.get("set-cookie");
		if (setCookie !== null) {
			const [pair] = setCookie.split(";");
			const value = pair.slice(pair.indexOf("=") + 1);
			cookie = value === "" || /Max-Age=0\b/i.test(setCookie) ? "" : pair;
		}
		return response;
	};
}

interface SetupOptions {
	admin?: boolean;
	plugins?: Plugin[];
	schema?: Schema;
	storage?: MontiConfig["storage"];
}

/** 실제 PostgreSQL DB + `startMonti` + `createHttpHandler` + 메모리 쿠키 `createHttpClient`를 조립한다. */
async function setup({ admin = true, plugins = [], schema: installedSchema = schema, storage }: SetupOptions = {}) {
	const { db, drop } = await createTestDatabase();
	const dir = await mkdtemp(path.join(tmpdir(), "monti-http-client-"));
	cleanups.push(drop, () => rm(dir, { recursive: true, force: true }));
	const config: MontiConfig = { name: "클라이언트 테스트", dev: true, plugins, storage };
	await migrateMonti({ db, schema: installedSchema, config });
	const files = { schemaFile: path.join(dir, "monti.schema.ts"), configFile: path.join(dir, "monti.config.ts") };
	const monti = startMonti({ db, schema: installedSchema, config, ...files });
	const handler = createHttpHandler(monti);
	const fetch = vi.fn(memoryFetch(handler));
	const client = createHttpClient<Monti & ToolsClient>({ fetch });
	if (admin) await client.admin.create({ email: EMAIL, password: PASSWORD });
	return { db, monti, client, fetch };
}

/** 비동기 호출이 던진 오류를 돌려준다. 성공하면 오류를 던진다. */
async function catchError(run: () => Promise<unknown>): Promise<unknown> {
	try {
		await run();
		throw new Error("예상한 오류가 던져지지 않았다");
	} catch (error) {
		return error;
	}
}

it("HTTP-CLI-29 실제 서버와 붙였을 때 관리자 생성·로그인 쿠키 유지·로그아웃이 그대로 동작한다", async () => {
	const { client } = await setup({ admin: false });
	const created = await client.admin.create({ email: EMAIL, password: PASSWORD });
	const session = await client.session.get();
	const templates = await client.templates.list();
	const deleted = await client.session.delete();
	// 타입 검증(실행하지 않음): 세션 조회·종료는 빈 입력만 받고 `token` 입력은 받지 않는다
	void (() => client.session.get({}, { signal: AbortSignal.abort() }));
	type SessionInput = NonNullable<Parameters<typeof client.session.get | typeof client.session.delete>[0]>;
	void (true satisfies { token: string } extends SessionInput ? false : true);
	const afterLogout = await catchError(() => client.templates.list());
	// HTTP-CLI-29.1
	expect([created, Object.hasOwn(created, "token")]).toEqual([{ id: expect.any(String), email: EMAIL }, false]);
	// HTTP-CLI-29.2
	expect([session, templates]).toEqual([{ admin: { id: created.id, email: EMAIL } }, []]);
	// HTTP-CLI-29.3
	expect([
		deleted,
		afterLogout instanceof HttpClientError,
		(afterLogout as HttpClientError).status,
		(afterLogout as HttpClientError).code,
	]).toEqual([undefined, true, 401, "UNAUTHORIZED"]);
});

it("HTTP-CLI-30 실제 서버와 붙였을 때 중첩 필터와 배열 조건으로 글 목록을 걸러 받을 수 있다", async () => {
	const { monti, client } = await setup();
	const draftInRange = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		fields: { title: "초안", views: 50 },
	});
	const publishedExcluded = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "published-post",
		fields: { title: "발행됨", views: 60 },
	});
	await monti.entries.publish(publicationInput(publishedExcluded));
	const changedOutOfRange = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "changed-post",
		fields: { title: "수정됨", views: 80 },
	});
	await monti.entries.publish(publicationInput(changedOutOfRange));
	await monti.entries.update({ id: changedOutOfRange.id, locale: "ko", fields: { title: "범위 밖", views: 200 } });
	const result = await client.entries.list({
		collection: "posts",
		draft: true,
		publication: ["draft", "changed"],
		where: { views: { from: 10, to: 100 } },
	});
	// HTTP-CLI-30.1
	expect({ ids: result.items.map((entry) => entry.id), total: result.total }).toEqual({
		ids: [draftInRange.id],
		total: 1,
	});
});

it("HTTP-CLI-31 실제 서버와 붙였을 때 `dryRun` 수정은 결과만 미리 보여주고 DB는 바꾸지 않는다", async () => {
	const { monti, client } = await setup();
	const entry = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		fields: { title: "원 제목" },
	});
	const preview = await client.dryRun.entries.update({
		id: entry.id,
		locale: "ko",
		fields: { title: "바뀐 제목" },
	});
	const actual = await client.entries.get({ id: entry.id, locale: "ko", draft: true });
	// HTTP-CLI-31.1
	expect(Array.isArray(preview) ? undefined : preview.fields.title).toBe("바뀐 제목");
	// HTTP-CLI-31.2
	expect(actual.fields.title).toBe("원 제목");
});

it("HTTP-CLI-32 실제 서버와 붙였을 때 플러그인이 추가한 고유 액션도 그대로 호출된다", async () => {
	const { client } = await setup({ plugins: [toolsPlugin] });
	const result = await client.tools.ping({ note: "hello" });
	// 타입 검증(실행하지 않음): 새 플러그인 리소스와 기존 코어 리소스 확장 쓰기는 `dryRun`에 있고, 읽기 동사는 없다
	void (() => client.dryRun.tools.ping({ note: "hello" }));
	void (true satisfies "list" extends keyof typeof client.dryRun.entries ? false : true);
	type ExtendedClient = ReturnType<
		typeof createHttpClient<
			Monti & {
				tools: {
					list: () => Promise<string[]>;
					get: (input: { id: string }) => Promise<string>;
					ping: () => Promise<void>;
				};
				entries: { reindex: (input: { collection: string }) => Promise<{ count: number }> };
			}
		>
	>;
	void (true satisfies "ping" extends keyof ExtendedClient["dryRun"]["tools"] ? true : false);
	void (true satisfies "list" extends keyof ExtendedClient["dryRun"]["tools"] ? false : true);
	void (true satisfies "get" extends keyof ExtendedClient["dryRun"]["tools"] ? false : true);
	void (true satisfies "reindex" extends keyof ExtendedClient["dryRun"]["entries"] ? true : false);
	void (true satisfies "list" extends keyof ExtendedClient["dryRun"]["entries"] ? false : true);
	// HTTP-CLI-32.1
	expect(result).toEqual({ pong: "hello" });
});

it("HTTP-CLI-33 실제 서버가 중복 슬러그 등으로 거절하면 같은 상태와 코드의 오류로 돌아온다", async () => {
	const { monti, client } = await setup();
	await monti.entries.create({ collection: "posts", locale: "ko", slug: "hello" });
	const error = await catchError(() => client.entries.create({ collection: "posts", locale: "ko", slug: "hello" }));
	// HTTP-CLI-33.1
	expect([
		error instanceof HttpClientError,
		(error as HttpClientError).status,
		(error as HttpClientError).code,
	]).toEqual([true, 409, "CONFLICT"]);
});

it("HTTP-CLI-36 HTTP 클라이언트도 조회했던 공개본의 버전이 바뀌면 취소할 수 없다", async () => {
	const { db, monti, client, fetch } = await setup();
	const entry = await monti.entries.create({ collection: "posts", locale: "ko", slug: "hello" });
	await monti.entries.publish({ ...publicationInput(entry), published_at: "2026-12-01T00:00:00.000Z" });
	const reviewed = await client.entries.get({ id: entry.id, locale: "ko", draft: true });
	if (reviewed.published_version === null) throw new Error("발행본이 없다");
	const input = {
		id: reviewed.id,
		locale: reviewed.locale,
		expected_version: reviewed.version,
		expected_published_version: reviewed.published_version,
	};
	const current = await monti.entries.get({ id: entry.id, locale: "ko", draft: true });
	await monti.entries.publish({ ...publicationInput(current), published_at: "2026-12-02T00:00:00.000Z" });
	const before = await publicationRows(db, entry.id);
	fetch.mockClear();

	const error = await catchError(() => client.entries.unpublish(input));
	const [url, init] = fetch.mock.calls[0] ?? [];
	// HTTP-CLI-36.1
	expect([url, init?.method, JSON.parse(String(init?.body))]).toEqual(["/api/entries/unpublish", "POST", input]);
	// HTTP-CLI-36.2
	expect([
		error instanceof HttpClientError,
		(error as HttpClientError).status,
		(error as HttpClientError).code,
	]).toEqual([true, 409, "CONFLICT"]);
	// HTTP-CLI-36.3
	expect(fetch.mock.calls).toHaveLength(1);
	// HTTP-CLI-36.4
	expect(await publicationRows(db, entry.id)).toEqual(before);
});

it("HTTP-CLI-37 식별자가 필요한 코어 get은 문자열 id 없이 호출하면 요청 전에 거절한다", async () => {
	const { monti, client, fetch } = await setup({
		plugins: [toolsPlugin],
		schema: { ...schema, locales: ["ko", "en"] },
		storage: {
			ticket: async (key) => ({ url: `https://upload.invalid/${key}`, headers: {} }),
			stat: async () => ({ mime: "image/png", size: 4 }),
			url: (key) => `https://media.invalid/${key}`,
			remove: async () => {},
		},
	});
	const first = await monti.entries.create({ collection: "posts", locale: "ko", slug: "one" });
	const second = await monti.entries.create({ collection: "posts", locale: "ko", slug: "two" });
	await monti.entries.publish(publicationInput(first));
	await monti.entries.publish(publicationInput(second));
	await monti.entries.addLocale({ id: first.id, locale: "en", slug: "one-en" });
	const trashed = await monti.entries.create({ collection: "posts", locale: "ko", slug: "trash" });
	await monti.trash.move({ id: trashed.id });
	const template = await monti.templates.create({ collection: "posts", name: "템플릿", content: { blocks: [] } });
	const upload = await monti.media.startUpload({ mime_type: "image/png", size: 4 });
	const storedMedia = await monti.media.create({ key: upload.key, filename: "fixture.png" });

	fetch.mockClear();
	const invalidArgs = [[], [{}], [{ id: 1 }], [{ id: null }]];
	const gets = [
		client.entries.get,
		client.media.get,
		client.templates.get,
		client.trash.get,
		client.translationStatus.get,
	];
	const invalid = await Promise.allSettled([
		...gets.flatMap((get) => invalidArgs.map((args) => Reflect.apply(get, undefined, args))),
		Reflect.apply(client.entries.get, undefined, [{ collection: "posts", locale: "ko", slug: "one" }]),
	]);
	// HTTP-CLI-37.1
	expect(
		invalid.map((result) =>
			result.status === "rejected" && result.reason instanceof HttpClientError
				? { status: result.reason.status, code: result.reason.code }
				: result,
		),
	).toEqual(Array.from({ length: gets.length * invalidArgs.length + 1 }, () => ({ status: 400, code: "BAD_REQUEST" })));
	// HTTP-CLI-37.2
	expect(fetch).not.toHaveBeenCalled();

	const entry = await client.entries.get({ id: first.id, locale: "ko" });
	const entryList = await client.entries.list({ collection: "posts", locale: "ko" });
	const media = await client.media.get({ id: storedMedia.id });
	const mediaList = await client.media.list();
	const templateRead = await client.templates.get({ id: template.id });
	const templateList = await client.templates.list({ collection: "posts" });
	const trash = await client.trash.get({ id: trashed.id });
	const trashList = await client.trash.list();
	const translation = await client.translationStatus.get({ id: first.id, locale: "en" });
	const translationList = await client.translationStatus.list({ id: first.id, locale: "en" });
	const singletonSchema = await client.schema.get();
	const singletonConfig = await client.config.get();
	const singletonSession = await client.session.get();
	const singletonPlugin = await client.tools.get();
	// HTTP-CLI-37.3
	expect({
		entries: [entry.id, entry.slug, entryList.items.map((item) => item.id).sort(), entryList.total],
		media: [media.id, mediaList.items.map((item) => item.id), mediaList.total],
		templates: [templateRead.id, templateList.map((item) => item.id)],
		trash: [trash.kind, trash.id, trashList.map((item) => item.id)],
		translation: [[translation.id, translation.locale], translationList.map((item) => [item.id, item.locale])],
		schema: singletonSchema,
		config: singletonConfig.name,
		session: singletonSession.admin?.email,
		plugin: singletonPlugin,
	}).toEqual({
		entries: [first.id, "one", [first.id, second.id].sort(), 2],
		media: [storedMedia.id, [storedMedia.id], 1],
		templates: [template.id, [template.id]],
		trash: ["entry", trashed.id, [trashed.id]],
		translation: [[first.id, "en"], [[first.id, "en"]]],
		schema: await monti.schema.get(),
		config: "클라이언트 테스트",
		session: EMAIL,
		plugin: { singleton: true },
	});
});
