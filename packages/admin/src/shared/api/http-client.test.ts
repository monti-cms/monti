import { describe, expect, it, vi } from "vitest";
import { observeAdminCall } from "./call.ts";
import { AdminClientError, isTransportFailure } from "./client.ts";
import { createHttpAdminClient, type HttpAdminClientOptions } from "./http-client.ts";

const POST_ID = "00000001-0000-4000-8000-000000000001";
const SAFE_MESSAGE = "요청을 처리하지 못했어요";

interface RecordedRequest {
	url: string;
	method: string | undefined;
	credentials: RequestInit["credentials"];
	headers: Headers;
	body: unknown;
	signal: AbortSignal | null | undefined;
}

/** 보낸 요청을 적고 `respond`의 응답을 돌려주는 `fetch`로 만든 클라이언트. */
function clientWith(
	respond: (init: RequestInit) => Response | Promise<Response>,
	options: Omit<HttpAdminClientOptions, "fetch"> = {},
) {
	const requests: RecordedRequest[] = [];
	const client = createHttpAdminClient({
		...options,
		fetch: async (input, init = {}) => {
			requests.push({
				url: String(input),
				method: init.method,
				credentials: init.credentials,
				headers: new Headers(init.headers),
				body: typeof init.body === "string" ? JSON.parse(init.body) : init.body,
				signal: init.signal,
			});
			return respond(init);
		},
	});
	return { client, requests };
}

const ok = (body: unknown) => () => Response.json(body);
const failing = (status: number, error: unknown) => () => Response.json({ error }, { status });

/** 신호가 끊기면 신호의 사유가 아닌 별도의 취소 예외로 거절하는 응답. */
const untilAborted = (init: RequestInit) =>
	new Promise<Response>((_resolve, reject) => {
		init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
	});

/** 거절된 값. 성공했으면 시험이 실패하도록 던진다. */
async function failureOf(work: Promise<unknown>): Promise<unknown> {
	try {
		await work;
	} catch (error) {
		return error;
	}
	throw new Error("거절되어야 하는데 성공했다");
}

/** `AdminClientError`로 거절된 값. 다른 값이면 시험이 실패하도록 던진다. */
async function adminFailureOf(work: Promise<unknown>): Promise<AdminClientError> {
	const error = await failureOf(work);
	if (error instanceof AdminClientError) return error;
	throw new Error("AdminClientError로 거절되어야 한다");
}

function creationFailureOf(baseUrl: string): unknown {
	try {
		createHttpAdminClient({ baseUrl });
	} catch (error) {
		return error;
	}
	throw new Error("만들 때 거절되어야 하는데 성공했다");
}

describe("createHttpAdminClient 핵심 요구사항", () => {
	it("ADM-API-1 글 목록을 조회하면 필터 조건을 쿼리로 붙여 요청하고 응답 결과를 돌려준다", async () => {
		const { client, requests } = clientWith(ok({ items: [], total: 0 }));
		const result = await client.entries.list({
			collection: "posts",
			folder_id: null,
			publication: ["draft", "changed"],
			limit: 20,
		});
		// ADM-API-1.1
		expect(requests).toMatchObject([
			{
				method: "GET",
				url: "/api/entries?collection=posts&folder_id=null&publication=draft&publication=changed&limit=20",
			},
		]);
		// ADM-API-1.2
		expect(requests[0]?.credentials).toBe("same-origin");
		// ADM-API-1.3
		expect(result).toEqual({ items: [], total: 0 });
	});

	it("ADM-API-26 글 하나를 조회하면 경로에 id를 싣고 언어와 초안 옵션을 쿼리로 보낸다", async () => {
		const { client, requests } = clientWith(ok({ id: POST_ID, locale: "ko" }));
		const result = await client.entries.get({ id: POST_ID, locale: "ko", draft: true });
		// ADM-API-26.1
		expect(requests).toMatchObject([{ method: "GET", url: `/api/entries/${POST_ID}?locale=ko&draft=true` }]);
		// ADM-API-26.2
		expect([requests[0]?.body, requests[0]?.headers.has("content-type")]).toEqual([undefined, false]);
		// ADM-API-26.3
		expect(result).toEqual({ id: POST_ID, locale: "ko" });
	});

	it("ADM-API-2 글 하나를 수정하면 경로에 id를 싣고 변경 내용만 JSON 본문으로 보낸다", async () => {
		const { client, requests } = clientWith(ok({ id: POST_ID, fields: { title: "새 제목" } }));
		const result = await client.entries.update({ id: POST_ID, fields: { title: "새 제목" } });
		// ADM-API-2.1
		expect(requests).toMatchObject([{ method: "PATCH", url: `/api/entries/${POST_ID}` }]);
		// ADM-API-2.2
		expect(requests[0]?.headers.get("content-type")).toBe("application/json");
		// ADM-API-2.3
		expect(requests[0]?.body).toEqual({ fields: { title: "새 제목" } });
		// ADM-API-2.4
		expect(result).toEqual({ id: POST_ID, fields: { title: "새 제목" } });
	});

	it("ADM-API-3 API 키 확인처럼 고유 동작을 호출하면 액션 경로로 본문을 보내고 결과를 돌려준다", async () => {
		const { client, requests } = clientWith(ok({ ok: true }));
		const result = await client.keys.check({ service: "openai", secret: "sk-test" });
		// ADM-API-3.1
		expect(requests).toMatchObject([{ method: "POST", url: "/api/keys/check" }]);
		// ADM-API-3.2
		expect(requests[0]?.body).toEqual({ service: "openai", secret: "sk-test" });
		// ADM-API-3.3
		expect(result).toEqual({ ok: true });
	});

	it("ADM-API-27 현재 세션을 조회하면 본문 없이 GET 요청하고 세션 정보를 돌려준다", async () => {
		const session = { admin: { id: "a-1", email: "admin@example.com" } };
		const { client, requests } = clientWith(ok(session));
		const result = await client.session.get();
		// ADM-API-27.1
		expect(requests).toMatchObject([{ method: "GET", url: "/api/session" }]);
		// ADM-API-27.2
		expect([requests[0]?.body, requests[0]?.headers.has("content-type")]).toEqual([undefined, false]);
		// ADM-API-27.3
		expect(result).toEqual(session);
	});

	it("ADM-API-28 로그인을 호출하면 이메일과 비밀번호를 POST 본문으로 보내고 완료 응답을 돌려준다", async () => {
		const { client, requests } = clientWith(ok({ ok: true }));
		const result = await client.session.create({ email: "admin@example.com", password: "secret" });
		// ADM-API-28.1
		expect(requests).toMatchObject([{ method: "POST", url: "/api/session" }]);
		// ADM-API-28.2
		expect(requests[0]?.body).toEqual({ email: "admin@example.com", password: "secret" });
		// ADM-API-28.3
		expect(result).toEqual({ ok: true });
	});

	it("ADM-API-29 로그아웃을 호출하면 본문 없이 DELETE 요청하고 빈 응답을 값 없이 끝낸다", async () => {
		const { client, requests } = clientWith(() => new Response(null, { status: 204 }));
		const result = await client.session.delete();
		// ADM-API-29.1
		expect(requests).toMatchObject([{ method: "DELETE", url: "/api/session" }]);
		// ADM-API-29.2
		expect([requests[0]?.body, requests[0]?.headers.has("content-type")]).toEqual([undefined, false]);
		// ADM-API-29.3
		expect(result).toBeUndefined();
	});

	it("ADM-API-4 서버 주소와 쿠키 정책, 기본 헤더를 지정하면 모든 요청에 반영된다", async () => {
		const { client, requests } = clientWith(ok({ locales: ["ko"], collections: {} }), {
			baseUrl: "/cms/api/",
			credentials: "include",
			headers: async () => ({ "X-App": "monti" }),
		});
		await client.schema.get({});
		// ADM-API-4.1
		expect(requests).toMatchObject([{ method: "GET", url: "/cms/api/schema" }]);
		// ADM-API-4.2
		expect(requests[0]?.credentials).toBe("include");
		// ADM-API-4.3
		expect(requests[0]?.headers.get("x-app")).toBe("monti");
	});

	it("ADM-API-5 통합 호출기로 플러그인 리소스를 호출하면 해당 리소스 경로로 요청하고 결과를 돌려준다", async () => {
		const { client, requests } = clientWith(ok({ archived: "m-1" }));
		const result = await client.call({ resource: "inbox", action: "archive" }, { id: "m-1" });
		// ADM-API-5.1
		expect(requests).toMatchObject([{ method: "POST", url: "/api/inbox/archive" }]);
		// ADM-API-5.2
		expect(requests[0]?.body).toEqual({ id: "m-1" });
		// ADM-API-5.3
		expect(result).toEqual({ archived: "m-1" });
	});

	it("ADM-API-6 통합 호출기에 시험 실행을 켜면 시험 실행 쿼리를 붙여 요청한다", async () => {
		const { client, requests } = clientWith(ok({ name: "시험" }));
		const result = await client.call({ resource: "config", action: "update" }, { name: "시험" }, { dryRun: true });
		// ADM-API-6.1
		expect(requests).toMatchObject([{ method: "PATCH", url: "/api/config?dryRun=true" }]);
		// ADM-API-6.2
		expect(requests[0]?.body).toEqual({ name: "시험" });
		// ADM-API-6.3
		expect(result).toEqual({ name: "시험" });
	});
});

describe("createHttpAdminClient 생성 · 시험 실행 거절", () => {
	it("ADM-API-7 서버 주소에 쿼리 문자열이 들어 있으면 클라이언트 생성 시 바로 거절한다", () => {
		const error = creationFailureOf("/api?x=1");
		// ADM-API-7.1
		expect(error).toBeInstanceOf(AdminClientError);
		// ADM-API-7.2
		expect(error).toMatchObject({ code: "BAD_REQUEST" });
	});

	it("ADM-API-31 서버 주소에 해시가 들어 있으면 클라이언트 생성 시 바로 거절한다", () => {
		const error = creationFailureOf("/api#hash");
		// ADM-API-31.1
		expect(error).toBeInstanceOf(AdminClientError);
		// ADM-API-31.2
		expect(error).toMatchObject({ code: "BAD_REQUEST" });
	});

	it("ADM-API-30 외부 효과 작업의 시험 실행을 서버가 거절하면 같은 거절 오류로 실패한다", async () => {
		const { client, requests } = clientWith(
			failing(400, { code: "BAD_REQUEST", message: "쓰기 작업만 시험 실행할 수 있다" }),
		);
		const error = await adminFailureOf(
			client.call({ resource: "media", action: "startUpload" }, { mime_type: "image/png", size: 10 }, { dryRun: true }),
		);
		// ADM-API-30.1
		expect(requests).toMatchObject([{ method: "POST", url: "/api/media/startUpload?dryRun=true" }]);
		// ADM-API-30.2
		expect(error.code).toBe("BAD_REQUEST");
	});

	it("ADM-API-39 읽기 작업의 시험 실행을 서버가 거절하면 같은 거절 오류로 실패한다", async () => {
		const { client, requests } = clientWith(
			failing(400, { code: "BAD_REQUEST", message: "쓰기 작업만 시험 실행할 수 있다" }),
		);
		const error = await adminFailureOf(client.call({ resource: "entries", action: "list" }, {}, { dryRun: true }));
		// ADM-API-39.1
		expect(requests).toMatchObject([{ method: "GET", url: "/api/entries?dryRun=true" }]);
		// ADM-API-39.2
		expect(error.code).toBe("BAD_REQUEST");
	});
});

describe("createHttpAdminClient 오류 정규화", () => {
	it("ADM-API-8 서버가 도메인 오류 JSON을 돌려주면 같은 코드와 메시지, 상세 정보로 실패한다", async () => {
		const { client, requests } = clientWith(
			failing(409, { code: "CONFLICT", message: "이미 있는 주소예요", details: { field: "slug" } }),
		);
		const { code, message, details } = await adminFailureOf(client.entries.update({ id: POST_ID, slug: "dup" }));
		// ADM-API-8.1
		expect({ code, message, details }).toEqual({
			code: "CONFLICT",
			message: "이미 있는 주소예요",
			details: { field: "slug" },
		});
		// ADM-API-8.2
		expect(requests).toHaveLength(1);
	});

	it("ADM-API-9 서버가 인증 필요 오류를 돌려주면 인증 오류 코드 그대로 실패한다", async () => {
		const { client, requests } = clientWith(failing(401, { code: "UNAUTHORIZED", message: "로그인이 필요해요" }));
		const error = await adminFailureOf(client.trash.list({}));
		// ADM-API-9.1
		expect(error.code).toBe("UNAUTHORIZED");
		// ADM-API-9.2
		expect(requests).toHaveLength(1);
	});

	it("ADM-API-35 로그인 요청이 인증 오류로 실패해도 세션 만료 감지를 발동하지 않는다", async () => {
		const { client } = clientWith(
			failing(401, { code: "UNAUTHORIZED", message: "이메일 또는 비밀번호가 맞지 않아요" }),
		);
		const onUnauthorized = vi.fn();
		const observed = observeAdminCall(client.call, onUnauthorized);
		const error = await adminFailureOf(
			observed({ resource: "session", action: "create" }, { email: "admin@example.com", password: "wrong-password" }),
		);
		// ADM-API-35.1
		expect(error.code).toBe("UNAUTHORIZED");
		// ADM-API-35.2
		expect(onUnauthorized).not.toHaveBeenCalled();
	});

	it("ADM-API-10 서버가 HTML 오류 페이지를 돌려주면 내부 오류로 바꾸고 원문과 요청 비밀값을 노출하지 않는다", async () => {
		const { client, requests } = clientWith(
			() => new Response("<html><body>secret-stack</body></html>", { status: 502 }),
		);
		const error = await adminFailureOf(client.keys.check({ service: "openai", secret: "sk-live-secret" }));
		// ADM-API-10.1
		expect(error.code).toBe("INTERNAL_ERROR");
		// ADM-API-10.2
		expect(error.message).not.toMatch(/secret-stack|<html>|sk-live-secret/);
		// ADM-API-10.2
		expect(error.message).toBe(SAFE_MESSAGE);
		// ADM-API-10.3
		expect(error.details).toBeUndefined();
		// ADM-API-10.4
		expect(requests).toHaveLength(1);
	});

	it("ADM-API-11 본문 크기 초과 오류 응답은 내부 오류로 정규화하고 원문과 상세 정보를 노출하지 않는다", async () => {
		const { client, requests } = clientWith(
			failing(413, { code: "PAYLOAD_TOO_LARGE", message: "raw-limit-secret", details: { max: 1048576 } }),
		);
		const error = await adminFailureOf(client.entries.create({ collection: "posts", locale: "ko" }));
		// ADM-API-11.1
		expect(error.code).toBe("INTERNAL_ERROR");
		// ADM-API-11.2
		expect(error.message).toBe(SAFE_MESSAGE);
		// ADM-API-11.3
		expect(error.details).toBeUndefined();
		// ADM-API-11.4
		expect(requests).toHaveLength(1);
	});

	it("ADM-API-32 허용되지 않은 메서드 오류 응답은 내부 오류로 정규화하고 원문과 상세 정보를 노출하지 않는다", async () => {
		const { client, requests } = clientWith(
			failing(405, { code: "METHOD_NOT_ALLOWED", message: "raw-method-secret", details: { allow: ["GET"] } }),
		);
		const error = await adminFailureOf(client.call({ resource: "schema", action: "delete" }));
		// ADM-API-32.1
		expect(error.code).toBe("INTERNAL_ERROR");
		// ADM-API-32.2
		expect(error.message).toBe(SAFE_MESSAGE);
		// ADM-API-32.3
		expect(error.details).toBeUndefined();
		// ADM-API-32.4
		expect(requests).toHaveLength(1);
	});

	it("ADM-API-12 성공 응답 본문이 올바른 JSON이 아니면 내부 오류로 실패하고 응답 원문을 노출하지 않는다", async () => {
		const { client, requests } = clientWith(() => new Response("<html>raw-token-leak</html>", { status: 200 }));
		const error = await adminFailureOf(client.schema.get({}));
		// ADM-API-12.1
		expect(error.code).toBe("INTERNAL_ERROR");
		// ADM-API-12.2
		expect(error.message).toBe(SAFE_MESSAGE);
		// ADM-API-12.3
		expect(error.details).toBeUndefined();
		// ADM-API-12.4
		expect(requests).toHaveLength(1);
	});

	it("ADM-API-13 네트워크 연결 오류가 나면 내부 오류로 정규화하고 예외 원문과 비밀값을 노출하지 않는다", async () => {
		const { client, requests } = clientWith(() => {
			throw new TypeError("Failed to fetch https://secret-token@internal.local/api");
		});
		const error = await adminFailureOf(client.config.get({}));
		// ADM-API-13.1
		expect(error.code).toBe("INTERNAL_ERROR");
		// ADM-API-13.2
		expect(error.message).toBe(SAFE_MESSAGE);
		// ADM-API-13.3
		expect(error.details).toBeUndefined();
		// ADM-API-13.4
		expect(requests).toHaveLength(1);
	});

	it("회귀: 자동 복구는 실제 전송 거절만 구분하고 같은 내부 오류의 서버 응답·해석 실패·취소는 구분하지 않는다", async () => {
		const cases = [
			clientWith(() => {
				throw new TypeError("failed fetch with private URL");
			}),
			clientWith(failing(500, { code: "INTERNAL_ERROR", message: SAFE_MESSAGE })),
			clientWith(() => new Response("<bad response>", { status: 200 })),
			clientWith(() => {
				throw new DOMException("aborted", "AbortError");
			}),
		];
		const marked = [];
		for (const { client, requests } of cases) {
			const error = await failureOf(client.config.get({}));
			marked.push({ transport: isTransportFailure(error), sends: requests.length });
		}
		expect(marked).toEqual([
			{ transport: true, sends: 1 },
			{ transport: false, sends: 1 },
			{ transport: false, sends: 1 },
			{ transport: false, sends: 1 },
		]);
	});
});

describe("createHttpAdminClient 서버 내부 오류", () => {
	it("회귀: 서버가 JSON으로 쓴 메시지는 HTTP 클라이언트가 지어내는 문구와 같아도 그대로 유지한다", async () => {
		const message = "HTTP 502 오류가 발생했다";
		const { client } = clientWith(failing(502, { code: "INTERNAL_ERROR", message }));
		const error = await adminFailureOf(client.config.get({}));
		expect([error.code, error.message, error.details]).toEqual(["INTERNAL_ERROR", message, undefined]);
	});

	it("회귀: 오류 응답의 본문을 읽는 사이 취소하면 원래 취소 사유로 실패한다", async () => {
		const reason = { kind: "그만두기" };
		const controller = new AbortController();
		const { client } = clientWith(() => {
			const response = new Response("<html>secret-stack</html>", { status: 502 });
			vi.spyOn(response, "arrayBuffer").mockImplementation(async () => {
				controller.abort(reason);
				return new ArrayBuffer(0);
			});
			return response;
		});
		const work = client.call({ resource: "entries", action: "list" }, {}, { signal: controller.signal });
		expect(await failureOf(work)).toBe(reason);
	});

	it("회귀: 도메인 코드에 대응하는 상태의 HTML 응답은 그 코드로 실패하고 원문을 노출하지 않는다", async () => {
		const { client } = clientWith(() => new Response("<html>secret-stack</html>", { status: 401 }));
		const error = await adminFailureOf(client.trash.list({}));
		expect(error.code).toBe("UNAUTHORIZED");
		expect(error.message).not.toContain("secret-stack");
	});

	it("회귀: 본문 앞에 BOM이 겹쳐 JSON이 아닌 401 응답은 본문에 적힌 코드로 둔갑하지 않는다", async () => {
		const bom = [0xef, 0xbb, 0xbf];
		const json = new TextEncoder().encode('{"error":{"code":"CONFLICT","message":"spoofed"}}');
		const { client } = clientWith(() => new Response(new Uint8Array([...bom, ...bom, ...json]), { status: 401 }));
		const error = await adminFailureOf(client.trash.list({}));
		expect(error.code).toBe("UNAUTHORIZED");
		expect(error.message).not.toContain("spoofed");
	});

	it("회귀: 서버가 JSON으로 답한 내부 오류는 서버의 메시지와 상세 정보를 유지한다", async () => {
		const { client } = clientWith(
			failing(500, { code: "INTERNAL_ERROR", message: "서버 내부 오류가 발생했다", details: { id: "r-1" } }),
		);
		const { code, message, details } = await adminFailureOf(client.config.get({}));
		expect({ code, message, details }).toEqual({
			code: "INTERNAL_ERROR",
			message: "서버 내부 오류가 발생했다",
			details: { id: "r-1" },
		});
	});
});

describe("createHttpAdminClient 취소 신호", () => {
	it("회귀: fetch가 취소를 무시하고 정상 응답을 돌려줘도 null 사유로 실패한다", async () => {
		const controller = new AbortController();
		const { client } = clientWith(() => {
			controller.abort(null);
			return Response.json({ items: [], total: 0 });
		});
		const work = client.call({ resource: "entries", action: "list" }, {}, { signal: controller.signal });
		expect(await failureOf(work)).toBeNull();
	});

	it("ADM-API-14 이미 취소된 신호로 호출하면 네트워크 요청을 보내지 않고 원래 취소 사유로 실패한다", async () => {
		const { client, requests } = clientWith(ok({}));
		const reason = { kind: "그만두기" };
		const controller = new AbortController();
		controller.abort(reason);
		const error = await failureOf(
			client.call({ resource: "entries", action: "list" }, {}, { signal: controller.signal }),
		);
		// ADM-API-14.1
		expect(error).toBe(reason);
		// ADM-API-14.2
		expect(requests).toHaveLength(0);
	});

	it("ADM-API-33 취소 사유가 null인 신호로 호출해도 null 사유를 잃지 않고 네트워크 요청을 보내지 않는다", async () => {
		const { client, requests } = clientWith(ok({}));
		const controller = new AbortController();
		controller.abort(null);
		const error = await failureOf(
			client.call({ resource: "entries", action: "list" }, {}, { signal: controller.signal }),
		);
		// ADM-API-33.1
		expect(error).toBeNull();
		// ADM-API-33.2
		expect(requests).toHaveLength(0);
	});

	it("ADM-API-15 요청 진행 중 신호가 취소되면 fetch가 다른 취소 예외를 던져도 원래 취소 사유를 보존한다", async () => {
		const { client, requests } = clientWith(untilAborted);
		const reason = { kind: "그만두기" };
		const controller = new AbortController();
		const failed = failureOf(client.call({ resource: "entries", action: "list" }, {}, { signal: controller.signal }));
		await vi.waitUntil(() => requests.length === 1);
		controller.abort(reason);
		// ADM-API-15.1
		expect(requests[0]?.signal).toBe(controller.signal);
		// ADM-API-15.2
		expect(await failed).toBe(reason);
	});

	it("ADM-API-34 취소 사유가 인증 오류 객체여도 원래 사유를 전파하고 세션 만료 감지를 발동하지 않는다", async () => {
		const { client, requests } = clientWith(untilAborted);
		const authReason = new AdminClientError("UNAUTHORIZED", "취소 사유");
		const onUnauthorized = vi.fn();
		const observed = observeAdminCall(client.call, onUnauthorized);
		const controller = new AbortController();
		const failed = failureOf(observed({ resource: "entries", action: "list" }, {}, { signal: controller.signal }));
		await vi.waitUntil(() => requests.length === 1);
		controller.abort(authReason);
		// ADM-API-34.1
		expect(await failed).toBe(authReason);
		// ADM-API-34.2
		expect(onUnauthorized).not.toHaveBeenCalled();
	});
});

describe("createHttpAdminClient 이름 검증 · 노출 범위", () => {
	it("ADM-API-16 예약 리소스 이름으로 통합 호출을 시도하면 네트워크 요청 없이 거절한다", async () => {
		const { client, requests } = clientWith(ok({}));
		const error = await adminFailureOf(client.call({ resource: "dryRun", action: "list" }));
		// ADM-API-16.1
		expect(error.code).toBe("BAD_REQUEST");
		// ADM-API-16.2
		expect(requests).toHaveLength(0);
	});

	it("ADM-API-17 경로 탐색 리소스 이름으로 통합 호출을 시도하면 네트워크 요청 없이 거절한다", async () => {
		const { client, requests } = clientWith(ok({}));
		const error = await adminFailureOf(client.call({ resource: "..", action: "list" }));
		// ADM-API-17.1
		expect(error.code).toBe("BAD_REQUEST");
		// ADM-API-17.2
		expect(requests).toHaveLength(0);
	});

	it("ADM-API-18 예약 액션 이름으로 통합 호출을 시도하면 네트워크 요청 없이 거절한다", async () => {
		const { client, requests } = clientWith(ok({}));
		const error = await adminFailureOf(client.call({ resource: "entries", action: "then" }));
		// ADM-API-18.1
		expect(error.code).toBe("BAD_REQUEST");
		// ADM-API-18.2
		expect(requests).toHaveLength(0);
	});

	it("ADM-API-19 관리자 계정 생성 리소스는 클라이언트 객체의 속성으로 노출하지 않는다", () => {
		const { client } = clientWith(ok({}));
		// ADM-API-19.1
		expect(Object.hasOwn(client, "admin")).toBe(false);
		// ADM-API-19.2
		expect((client as unknown as Record<string, unknown>).admin).toBeUndefined();
	});

	it("회귀: 비어 있거나 경로 탐색 · 예약 이름이면 리소스든 액션이든 네트워크 요청 없이 거절한다", async () => {
		const { client, requests } = clientWith(ok({}));
		const names = ["", ".", "..", "then", "toJSON", "toString", "valueOf", "dryRun"];
		const targets = names.flatMap((name) => [
			{ resource: name, action: "list" },
			{ resource: "inbox", action: name },
		]);
		const codes = await Promise.all(targets.map(async (target) => (await adminFailureOf(client.call(target))).code));
		expect(new Set(codes)).toEqual(new Set(["BAD_REQUEST"]));
		expect(requests).toHaveLength(0);
	});
});
