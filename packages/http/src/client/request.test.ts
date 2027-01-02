import { expect, it } from "vitest";
import { createHttpClient } from "./client";
import { HttpClientError } from "./error";
import type { HttpFetch } from "./types";

interface RecordedRequest {
	url: string;
	method: string;
	headers: Headers;
	body: RequestInit["body"];
}

/** 요청을 기록하고 지정 상태의 응답을 돌려주는 커스텀 `fetch`. */
function recorder(status = 200, payload: unknown = {}) {
	const calls: RecordedRequest[] = [];
	const fetch: HttpFetch = async (input, init) => {
		calls.push({
			url: String(input),
			method: init?.method ?? "GET",
			headers: new Headers(init?.headers),
			body: init?.body,
		});
		if (status === 204) return new Response(null, { status: 204 });
		return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
	};
	return { calls, fetch };
}

/** `url`의 경로와 쿼리 파라미터를 분리해 돌려준다. */
function splitUrl(url: string) {
	const [pathname, search = ""] = url.split("?");
	return { pathname, params: new URLSearchParams(search) };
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

/** 오류가 `400 BAD_REQUEST` `HttpClientError`인지 확인용 요약. */
function badRequestSummary(error: unknown) {
	return error instanceof HttpClientError ? { instance: true, status: error.status, code: error.code } : error;
}

const BAD_REQUEST = { instance: true, status: 400, code: "BAD_REQUEST" };

/** 경계 테스트에서 임의 형태 입력을 넘기기 위한 느슨한 클라이언트 타입. */
interface LooseEntriesClient {
	entries: {
		list: (input: unknown) => Promise<unknown>;
		create: (input: unknown) => Promise<unknown>;
	};
}

it("HTTP-CLI-1 목록을 조회하면 필터·페이지 조건을 쿼리 문자열로 붙여 GET 요청한다", async () => {
	const { calls, fetch } = recorder(200, { items: [], total: 0 });
	const client = createHttpClient({ fetch });
	const sharedRange = { from: 10 };
	await client.entries.list({
		collection: "posts",
		folder_id: null,
		limit: 20,
		publication: ["draft", "changed"],
		where: { views: sharedRange, score: sharedRange, featured: { eq: true }, dryRun: { eq: true } },
		search: undefined,
	});
	const [req] = calls;
	const { pathname, params } = splitUrl(req.url);
	// HTTP-CLI-1.1
	expect(req.method).toBe("GET");
	// HTTP-CLI-1.2
	expect(pathname).toBe("/api/entries");
	// HTTP-CLI-1.3
	expect([req.body, req.headers.get("content-type")]).toEqual([undefined, null]);
	// HTTP-CLI-1.4
	expect({
		collection: params.get("collection"),
		folder_id: params.get("folder_id"),
		limit: params.get("limit"),
		from: params.get("where.views.from"),
		scoreFrom: params.get("where.score.from"),
		featured: params.get("where.featured.eq"),
		nestedDryRun: params.get("where.dryRun.eq"),
	}).toEqual({
		collection: "posts",
		folder_id: "null",
		limit: "20",
		from: "10",
		scoreFrom: "10",
		featured: "true",
		nestedDryRun: "true",
	});
	// HTTP-CLI-1.5
	expect(params.getAll("publication")).toEqual(["draft", "changed"]);
	// HTTP-CLI-1.6
	expect(params.has("search")).toBe(false);
});

it("HTTP-CLI-2 `schema`·`config`처럼 하나뿐인 리소스는 `id` 없이 `GET /api/<리소스>`로 조회한다", async () => {
	const { calls, fetch } = recorder(200, { locales: ["ko"], collections: {} });
	const client = createHttpClient({ fetch });
	await client.schema.get();
	const [req] = calls;
	// HTTP-CLI-2.1
	expect(req.method).toBe("GET");
	// HTTP-CLI-2.2
	expect(req.url).toBe("/api/schema");
	// HTTP-CLI-2.3
	expect([req.body, req.headers.get("content-type")]).toEqual([undefined, null]);
});

it("HTTP-CLI-3 `id`로 항목 하나를 조회하면 `GET /api/<리소스>/<id>`로 보내고 나머지 옵션만 쿼리로 붙인다", async () => {
	const { calls, fetch } = recorder(200, { id: "a/b c" });
	const client = createHttpClient({ fetch });
	await client.entries.get({ id: "a/b c", locale: "ko" });
	const [req] = calls;
	const { pathname, params } = splitUrl(req.url);
	// HTTP-CLI-3.1
	expect(req.method).toBe("GET");
	// HTTP-CLI-3.2
	expect(pathname).toBe("/api/entries/a%2Fb%20c");
	// HTTP-CLI-3.3
	expect([...params.entries()]).toEqual([["locale", "ko"]]);
});

it("HTTP-CLI-4 `id`로 항목 하나를 수정하면 `PATCH /api/<리소스>/<id>`로 보내고 바꿀 내용만 본문에 담는다", async () => {
	const { calls, fetch } = recorder(200, { id: "a/b c" });
	const client = createHttpClient({ fetch });
	await client.entries.update({ id: "a/b c", fields: { title: "새 제목" } });
	const [req] = calls;
	const parsed = JSON.parse(String(req.body));
	// HTTP-CLI-4.1
	expect(req.method).toBe("PATCH");
	// HTTP-CLI-4.2
	expect(req.url).toBe("/api/entries/a%2Fb%20c");
	// HTTP-CLI-4.3
	expect(req.headers.get("content-type")).toBe("application/json");
	// HTTP-CLI-4.4
	expect([parsed, Object.hasOwn(parsed, "id")]).toEqual([{ fields: { title: "새 제목" } }, false]);
});

it("HTTP-CLI-5 `id`로 항목 하나를 삭제하면 `DELETE /api/<리소스>/<id>`로 본문 없이 보낸다", async () => {
	const { calls, fetch } = recorder(204);
	const client = createHttpClient({ fetch });
	await client.templates.delete({ id: "a/b c" });
	const [req] = calls;
	// HTTP-CLI-5.1
	expect(req.method).toBe("DELETE");
	// HTTP-CLI-5.2
	expect(req.url).toBe("/api/templates/a%2Fb%20c");
	// HTTP-CLI-5.3
	expect([req.body, req.headers.get("content-type")]).toEqual([undefined, null]);
});

it("HTTP-CLI-6 새 항목을 만들면 입력에 `id`가 있어도 경로로 빼지 않고 `POST /api/<리소스>` 본문 그대로 보낸다", async () => {
	const { calls, fetch } = recorder(201, { id: "custom-id" });
	const client = createHttpClient({ fetch });
	const input = { id: "custom-id", collection: "posts", locale: "ko" };
	await client.entries.create(input);
	const [req] = calls;
	// HTTP-CLI-6.1
	expect(req.method).toBe("POST");
	// HTTP-CLI-6.2
	expect(req.url).toBe("/api/entries");
	// HTTP-CLI-6.3
	expect(req.headers.get("content-type")).toBe("application/json");
	// HTTP-CLI-6.4
	expect(JSON.parse(String(req.body))).toEqual({ id: "custom-id", collection: "posts", locale: "ko" });
});

it("HTTP-CLI-7 여러 항목을 한 번에 수정하거나 단일 설정을 수정할 때는 `PATCH /api/<리소스>` 본문으로 보낸다", async () => {
	const { calls, fetch } = recorder(200, []);
	const client = createHttpClient({ fetch });
	await client.entries.update({ ids: ["id-1", "id-2"], folder_id: null });
	const [req] = calls;
	// HTTP-CLI-7.1
	expect(req.method).toBe("PATCH");
	// HTTP-CLI-7.2
	expect(req.url).toBe("/api/entries");
	// HTTP-CLI-7.3
	expect(req.headers.get("content-type")).toBe("application/json");
	// HTTP-CLI-7.4
	expect(JSON.parse(String(req.body))).toEqual({ ids: ["id-1", "id-2"], folder_id: null });
});

it("HTTP-CLI-8 조건을 지정해 여러 항목을 삭제할 때는 `DELETE /api/<리소스>` 본문으로 보낸다", async () => {
	const { calls, fetch } = recorder(200, []);
	const client = createHttpClient({ fetch });
	await client.trash.delete({ all: true });
	const [req] = calls;
	// HTTP-CLI-8.1
	expect(req.method).toBe("DELETE");
	// HTTP-CLI-8.2
	expect(req.url).toBe("/api/trash");
	// HTTP-CLI-8.3
	expect(req.headers.get("content-type")).toBe("application/json");
	// HTTP-CLI-8.4
	expect(JSON.parse(String(req.body))).toEqual({ all: true });
});

it("HTTP-CLI-9 로그아웃처럼 입력 없이 삭제할 때는 `DELETE /api/<리소스>`로 본문 없이 보낸다", async () => {
	const { calls, fetch } = recorder(204);
	const client = createHttpClient({ fetch });
	await client.session.delete();
	const [req] = calls;
	// HTTP-CLI-9.1
	expect(req.method).toBe("DELETE");
	// HTTP-CLI-9.2
	expect(req.url).toBe("/api/session");
	// HTTP-CLI-9.3
	expect([req.body, req.headers.get("content-type")]).toEqual([undefined, null]);
});

it("HTTP-CLI-10 발행(`publish`) 같은 고유 액션은 입력에 `id`가 있어도 `POST /api/<리소스>/<액션>` 본문으로 보낸다", async () => {
	const { calls, fetch } = recorder(200, { id: "entry-1" });
	const client = createHttpClient({ fetch });
	await client.entries.publish({
		id: "entry-1",
		locale: "ko",
		expected_updated_at: "2026-12-01T00:00:00.000Z",
		expected_published: null,
	});
	const [req] = calls;
	// HTTP-CLI-10.1
	expect(req.method).toBe("POST");
	// HTTP-CLI-10.2
	expect(req.url).toBe("/api/entries/publish");
	// HTTP-CLI-10.3
	expect(req.headers.get("content-type")).toBe("application/json");
	// HTTP-CLI-10.4
	expect(JSON.parse(String(req.body))).toEqual({
		id: "entry-1",
		locale: "ko",
		expected_updated_at: "2026-12-01T00:00:00.000Z",
		expected_published: null,
	});
});

it("HTTP-CLI-11 `client.dryRun`으로 쓰기 작업을 부르면 `?dryRun=true`를 붙여 보낸다", async () => {
	const { calls, fetch } = recorder(200, { id: "entry-1" });
	const client = createHttpClient({ fetch });
	await client.dryRun.entries.update({ id: "entry-1", fields: { title: "미리보기" } });
	const [req] = calls;
	const parsed = JSON.parse(String(req.body));
	// HTTP-CLI-11.1
	expect(req.method).toBe("PATCH");
	// HTTP-CLI-11.2
	expect(req.url).toBe("/api/entries/entry-1?dryRun=true");
	// HTTP-CLI-11.3
	expect([parsed, Object.hasOwn(parsed, "dryRun")]).toEqual([{ fields: { title: "미리보기" } }, false]);
});

it("HTTP-CLI-12 실수로 `await client`를 해도 요청을 보내지 않고 그대로 통과한다", async () => {
	const { calls, fetch } = recorder();
	const client = createHttpClient({ fetch });
	const entries = client.entries;
	const dryRun = client.dryRun;
	const resolvedClient = await client;
	const resolvedEntries = await entries;
	const resolvedDryRun = await dryRun;
	const tag = Reflect.get(client, Symbol.toStringTag);
	const entryTag = Reflect.get(entries, Symbol.toStringTag);
	const rootThen = Reflect.get(client, "then");
	const entryThen = Reflect.get(entries, "then");
	// HTTP-CLI-12.1
	expect(resolvedClient).toBe(client);
	// HTTP-CLI-12.2
	expect([resolvedEntries === entries, resolvedDryRun === dryRun]).toEqual([true, true]);
	// HTTP-CLI-12.3
	expect([tag, entryTag, rootThen, entryThen]).toEqual([undefined, undefined, undefined, undefined]);
	// HTTP-CLI-12.4
	expect(calls.length).toBe(0);
});

it("HTTP-CLI-13 `id`가 빈 문자열이거나 `.`·`..`이면 요청을 보내기 전에 막는다", async () => {
	const { calls, fetch } = recorder();
	const client = createHttpClient({ fetch });
	const results = [];
	for (const id of ["", ".", ".."]) {
		results.push(badRequestSummary(await catchError(() => client.entries.get({ id }))));
	}
	// HTTP-CLI-13.1
	expect(results).toEqual([BAD_REQUEST, BAD_REQUEST, BAD_REQUEST]);
	// HTTP-CLI-13.2
	expect(calls.length).toBe(0);
});

it("HTTP-CLI-14 목록 조회 조건에 빈 배열이나 객체·`null`이 섞인 배열이 있으면 요청을 보내기 전에 막는다", async () => {
	const { calls, fetch } = recorder();
	const client = createHttpClient<LooseEntriesClient>({ fetch });
	const cases = [{ publication: [] }, { publication: [null] }, { publication: [{ a: 1 }] }, { publication: [["a"]] }];
	const results = [];
	for (const input of cases) {
		results.push(badRequestSummary(await catchError(() => client.entries.list(input))));
	}
	// HTTP-CLI-14.1
	expect(results).toEqual([BAD_REQUEST, BAD_REQUEST, BAD_REQUEST, BAD_REQUEST]);
	// HTTP-CLI-14.2
	expect(calls.length).toBe(0);
});

it("HTTP-CLI-15 목록 조회 조건에 점(`.`)이 든 키나 `dryRun`·금지 키·순환 참조가 있으면 요청을 보내기 전에 막는다", async () => {
	const { calls, fetch } = recorder();
	const client = createHttpClient<LooseEntriesClient>({ fetch });
	const withKey = (key: string) => {
		const obj = Object.create(null) as Record<string, unknown>;
		obj[key] = "x";
		return obj;
	};
	const circular: Record<string, unknown> = {};
	circular.self = circular;
	const nestedCircular: Record<string, unknown> = {};
	nestedCircular.self = nestedCircular;
	const cases: unknown[] = [
		{ where: { "a.b": { eq: "x" } } },
		{ dryRun: true },
		withKey("__proto__"),
		withKey("constructor"),
		withKey("prototype"),
		circular,
		{ where: nestedCircular },
	];
	const results = [];
	for (const input of cases) {
		results.push(badRequestSummary(await catchError(() => client.entries.list(input))));
	}
	// HTTP-CLI-15.1
	expect(results).toEqual(Array(cases.length).fill(BAD_REQUEST));
	// HTTP-CLI-15.2
	expect(calls.length).toBe(0);
});

it("HTTP-CLI-16 보낼 본문에 순환 참조가 있어 JSON으로 만들 수 없으면 요청을 보내기 전에 막는다", async () => {
	const { calls, fetch } = recorder();
	const client = createHttpClient<LooseEntriesClient>({ fetch });
	const circular: Record<string, unknown> = {};
	circular.self = circular;
	const unserializable = { toJSON: () => undefined };
	const results = [
		badRequestSummary(await catchError(() => client.entries.create(circular))),
		badRequestSummary(await catchError(() => client.entries.create(unserializable))),
	];
	// HTTP-CLI-16.1
	expect(results).toEqual([BAD_REQUEST, BAD_REQUEST]);
	// HTTP-CLI-16.2
	expect(calls.length).toBe(0);
});

it("HTTP-CLI-34 클라이언트를 `JSON.stringify`나 문자열 변환에 넘겨도 요청을 보내지 않는다", () => {
	const { calls, fetch } = recorder();
	const client = createHttpClient({ fetch });
	const serialized = [JSON.stringify(client), JSON.stringify(client.entries)];
	const accessed = [client, client.entries].flatMap((target) =>
		["toJSON", "toString", "valueOf"].map((name) => Reflect.get(target, name)),
	);
	// HTTP-CLI-34.1
	expect(serialized).toEqual(["{}", "{}"]);
	// HTTP-CLI-34.2
	expect(accessed).toEqual(Array(6).fill(undefined));
	// HTTP-CLI-34.3
	expect(calls.length).toBe(0);
});
