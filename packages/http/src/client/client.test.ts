import { expect, it } from "vitest";
import { createHttpClient } from "./client";
import { HttpClientError } from "./error";
import type { HttpFetch } from "./types";

/** 비동기 호출이 던진 오류를 돌려준다. 성공하면 오류를 던진다. */
async function catchError(run: () => Promise<unknown>): Promise<unknown> {
	try {
		await run();
		throw new Error("예상한 오류가 던져지지 않았다");
	} catch (error) {
		return error;
	}
}

it("HTTP-CLI-17 `baseUrl`에 끝 슬래시나 절대 주소를 넣어도 요청 경로가 깔끔하게 합쳐진다", async () => {
	const urls: string[] = [];
	const fetch: HttpFetch = async (input) => {
		urls.push(String(input));
		return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
	};
	const bases = [undefined, "", "/", "/cms/api/", "https://cms.example.com/api", "https://cms.example.com/api/"];
	for (const baseUrl of bases) {
		await createHttpClient({ baseUrl, fetch }).templates.list();
	}
	// HTTP-CLI-17.1
	expect(urls.slice(0, 4)).toEqual(["/api/templates", "/templates", "/templates", "/cms/api/templates"]);
	// HTTP-CLI-17.2
	expect(urls.slice(4)).toEqual(["https://cms.example.com/api/templates", "https://cms.example.com/api/templates"]);
});

it("HTTP-CLI-18 쿠키는 기본적으로 같은 출처에만 보내고 옵션으로 바꿀 수 있다", async () => {
	const seen: RequestInit["credentials"][] = [];
	const fetch: HttpFetch = async (_input, init) => {
		seen.push(init?.credentials);
		return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
	};
	await createHttpClient({ fetch }).templates.list();
	await createHttpClient({ fetch, credentials: "include" }).templates.list();
	// HTTP-CLI-18.1
	expect(seen[0]).toBe("same-origin");
	// HTTP-CLI-18.2
	expect(seen[1]).toBe("include");
});

it("HTTP-CLI-19 기본 헤더 위에 호출별 헤더를 덮어쓰고 JSON 본문 요청에서는 `Content-Type`을 유지한다", async () => {
	let captured = new Headers();
	const fetch: HttpFetch = async (_input, init) => {
		captured = new Headers(init?.headers);
		return new Response("{}", { status: 201, headers: { "content-type": "application/json" } });
	};
	const client = createHttpClient({
		fetch,
		headers: async () => ({ "X-App": "monti", "X-Req": "default", "Content-Type": "text/plain" }),
	});
	await client.entries.create({ collection: "posts", locale: "ko" }, { headers: { "x-req": "override" } });
	// HTTP-CLI-19.1
	expect(captured.get("x-app")).toBe("monti");
	// HTTP-CLI-19.2
	expect(captured.get("x-req")).toBe("override");
	// HTTP-CLI-19.3
	expect(captured.get("content-type")).toBe("application/json");
});

it("HTTP-CLI-20 서버가 JSON을 돌려주면 파싱한 객체를 그대로 반환한다", async () => {
	const fetch: HttpFetch = async () =>
		new Response(JSON.stringify({ id: "tpl-1", name: "기본" }), {
			status: 201,
			headers: { "content-type": "application/json" },
		});
	const client = createHttpClient({ fetch });
	const result = await client.templates.create({
		collection: "posts",
		name: "기본",
		content: { blocks: [] },
	});
	// HTTP-CLI-20.1
	expect(result).toEqual({ id: "tpl-1", name: "기본" });
});

it("HTTP-CLI-21 서버가 빈 응답(`204`)을 주면 본문을 읽지 않고 값 없이 끝난다", async () => {
	let bodyRead = false;
	const fetch: HttpFetch = async () => {
		const response = new Response(null, { status: 204 });
		Object.defineProperties(response, {
			text: {
				value: async () => {
					bodyRead = true;
					return "";
				},
			},
			json: {
				value: async () => {
					bodyRead = true;
					return null;
				},
			},
		});
		return response;
	};
	const client = createHttpClient({ fetch });
	const result = await client.templates.delete({ id: "tpl-1" });
	// HTTP-CLI-21.1
	expect(result).toBeUndefined();
	// HTTP-CLI-21.2
	expect(bodyRead).toBe(false);
});

it("HTTP-CLI-22 서버가 오류 JSON을 돌려주면 상태·코드·메시지·상세를 담은 오류를 던진다", async () => {
	const cases: { status: number; code: string; message: string; details?: unknown }[] = [
		{ status: 400, code: "BAD_REQUEST", message: "입력 오류", details: { field: "title" } },
		{ status: 401, code: "UNAUTHORIZED", message: "인증 필요" },
		{ status: 403, code: "FORBIDDEN", message: "권한 없음" },
		{ status: 404, code: "NOT_FOUND", message: "대상 없음" },
		{ status: 405, code: "METHOD_NOT_ALLOWED", message: "허용되지 않은 메서드" },
		{ status: 409, code: "CONFLICT", message: "중복 충돌" },
		{ status: 413, code: "PAYLOAD_TOO_LARGE", message: "본문 크기 초과" },
		{ status: 500, code: "INTERNAL_ERROR", message: "서버 내부 오류" },
	];
	const errors: unknown[] = [];
	const counts: number[] = [];
	for (const entry of cases) {
		let calls = 0;
		const fetch: HttpFetch = async () => {
			calls += 1;
			const error =
				entry.details === undefined
					? { code: entry.code, message: entry.message }
					: { code: entry.code, message: entry.message, details: entry.details };
			return new Response(JSON.stringify({ error }), {
				status: entry.status,
				headers: { "content-type": "application/json" },
			});
		};
		errors.push(await catchError(() => createHttpClient({ fetch }).templates.list()));
		counts.push(calls);
	}
	// HTTP-CLI-22.1
	expect(errors.every((error) => error instanceof HttpClientError)).toBe(true);
	// HTTP-CLI-22.2
	expect(
		errors.map((error) => {
			const e = error as HttpClientError;
			return { status: e.status, code: e.code, message: e.message };
		}),
	).toEqual(cases.map(({ status, code, message }) => ({ status, code, message })));
	// HTTP-CLI-22.3
	expect(errors.map((error) => (error as HttpClientError).details)).toEqual(cases.map((entry) => entry.details));
	// HTTP-CLI-22.4
	expect(counts).toEqual(Array(cases.length).fill(1));
});

it("HTTP-CLI-23 `baseUrl`에 `?`나 `#`가 붙어 있으면 클라이언트를 만들 때 바로 거절한다", () => {
	const results = [
		() => createHttpClient({ baseUrl: "/api?foo=1" }),
		() => createHttpClient({ baseUrl: "/api#bar" }),
	].map((create) => {
		try {
			create();
			return false;
		} catch {
			return true;
		}
	});
	// HTTP-CLI-23.1
	expect(results).toEqual([true, true]);
});

it("HTTP-CLI-24 여러 요청을 동시에 보내도 각 요청의 헤더와 취소 신호가 섞이지 않는다", async () => {
	const seen: { reqId: string | null; base: string | null; signal: AbortSignal | null | undefined }[] = [];
	const fetch: HttpFetch = async (_input, init) => {
		const headers = new Headers(init?.headers);
		seen.push({ reqId: headers.get("x-req-id"), base: headers.get("x-base"), signal: init?.signal });
		return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
	};
	const client = createHttpClient({ fetch, headers: { "x-base": "shared" } });
	const first = new AbortController();
	const second = new AbortController();
	await Promise.all([
		client.templates.list({}, { headers: { "x-req-id": "first" }, signal: first.signal }),
		client.templates.list({}, { headers: { "x-req-id": "second" }, signal: second.signal }),
	]);
	const byId = new Map(seen.map((item) => [item.reqId, item]));
	// HTTP-CLI-24.1
	expect([byId.get("first")?.base, byId.get("second")?.base, byId.size]).toEqual(["shared", "shared", 2]);
	// HTTP-CLI-24.2
	expect([byId.get("first")?.signal, byId.get("second")?.signal]).toEqual([first.signal, second.signal]);
});

it("HTTP-CLI-25 요청을 취소하면 취소 오류가 그대로 나오고 재시도하지 않는다", async () => {
	const abortError = new DOMException("aborted", "AbortError");
	let calls = 0;
	const fetch: HttpFetch = async (_input, init) => {
		calls += 1;
		if (init?.signal?.aborted) throw abortError;
		return new Response("[]", { status: 200 });
	};
	const controller = new AbortController();
	controller.abort();
	const error = await catchError(() => createHttpClient({ fetch }).templates.list({}, { signal: controller.signal }));
	const streamAbort = new DOMException("body aborted", "AbortError");
	let streamCalls = 0;
	const streamFetch: HttpFetch = async () => {
		streamCalls += 1;
		const body = new ReadableStream({
			start(ctrl) {
				ctrl.error(streamAbort);
			},
		});
		return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
	};
	const bodyError = await catchError(() => createHttpClient({ fetch: streamFetch }).templates.list());
	// HTTP-CLI-25.1
	expect(error).toBe(abortError);
	// HTTP-CLI-25.2
	expect(calls).toBe(1);
	// HTTP-CLI-25.3
	expect([bodyError, streamCalls]).toEqual([streamAbort, 1]);
});

it("HTTP-CLI-26 네트워크 연결이 실패하면 오류가 그대로 나오고 재시도하지 않는다", async () => {
	const networkError = new TypeError("Failed to fetch");
	let calls = 0;
	const fetch: HttpFetch = async () => {
		calls += 1;
		throw networkError;
	};
	const error = await catchError(() =>
		createHttpClient({ fetch }).entries.create({ collection: "posts", locale: "ko" }),
	);
	// HTTP-CLI-26.1
	expect(error).toBe(networkError);
	// HTTP-CLI-26.2
	expect(calls).toBe(1);
});

it("HTTP-CLI-27 프록시 HTML 오류처럼 비표준 실패 응답이 와도 원문이나 비밀번호가 새지 않게 막아 오류를 던진다", async () => {
	const html = "<html><body><h1>502 Bad Gateway</h1></body></html>";
	const cases = [
		{ status: 400, expectedCode: "BAD_REQUEST", respond: () => new Response("null", { status: 400 }) },
		{ status: 401, expectedCode: "UNAUTHORIZED", respond: () => new Response("[]", { status: 401 }) },
		{ status: 403, expectedCode: "FORBIDDEN", respond: () => new Response('{"error":null}', { status: 403 }) },
		{ status: 404, expectedCode: "NOT_FOUND", respond: () => new Response("", { status: 404 }) },
		{
			status: 405,
			expectedCode: "METHOD_NOT_ALLOWED",
			respond: () => new Response('{"error":{"code":123,"message":"x"}}', { status: 405 }),
		},
		{
			status: 409,
			expectedCode: "CONFLICT",
			respond: () => new Response('{"error":"raw"}', { status: 409, headers: { "content-type": "application/json" } }),
		},
		{
			status: 413,
			expectedCode: "PAYLOAD_TOO_LARGE",
			respond: () => new Response('{"error":{"code":"X","message":123}}', { status: 413 }),
		},
		{
			status: 502,
			expectedCode: "INTERNAL_ERROR",
			respond: () => new Response(html, { status: 502, headers: { "content-type": "text/html" } }),
		},
	];
	const errors: HttpClientError[] = [];
	const counts: number[] = [];
	for (const item of cases) {
		let calls = 0;
		const fetch: HttpFetch = async () => {
			calls += 1;
			return item.respond();
		};
		const client = createHttpClient({ fetch, headers: { Authorization: "Bearer secret-hdr" } });
		const error = await catchError(() =>
			client.session.create({ email: "admin@example.com", password: "super-secret-pw" }),
		);
		errors.push(error as HttpClientError);
		counts.push(calls);
	}
	const combined = errors.map((e) => `${e.message} ${JSON.stringify(e.details ?? "")}`).join("\n");
	// HTTP-CLI-27.1
	expect(errors.map((e) => [e instanceof HttpClientError, e.status, e.code])).toEqual(
		cases.map(({ status, expectedCode }) => [true, status, expectedCode]),
	);
	// HTTP-CLI-27.2
	expect([
		combined.includes("502 Bad Gateway"),
		combined.includes("<html>"),
		combined.includes("super-secret-pw"),
		combined.includes("secret-hdr"),
	]).toEqual([false, false, false, false]);
	// HTTP-CLI-27.3
	expect(counts).toEqual(Array(cases.length).fill(1));
});

it("HTTP-CLI-28 성공 응답인데 JSON이 깨져 있으면 잘못된 응답 오류를 던진다", async () => {
	let calls = 0;
	const fetch: HttpFetch = async () => {
		calls += 1;
		return new Response("{broken", { status: 200, headers: { "content-type": "application/json" } });
	};
	const error = await catchError(() => createHttpClient({ fetch }).templates.list());
	// HTTP-CLI-28.1
	expect([
		error instanceof HttpClientError,
		(error as HttpClientError).status,
		(error as HttpClientError).code,
	]).toEqual([true, 200, "INVALID_RESPONSE"]);
	// HTTP-CLI-28.2
	expect(calls).toBe(1);
});
