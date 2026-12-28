import { type MontiConfig, MontiError } from "@monti-cms/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeMonti, SIGNED_IN, SIGNED_OUT } from "./__test__/fake-monti.ts";
import { adminRoute } from "./route.ts";

const draft = vi.hoisted(() => ({ isEnabled: false, enable: vi.fn(), disable: vi.fn() }));
vi.mock("next/headers", () => ({ draftMode: async () => draft }));

afterEach(() => {
	vi.clearAllMocks();
});

const statusAndHeader = (response: Response, name: string) => [response.status, response.headers.get(name)];

const ID = "11111111-1111-4111-8111-111111111111";

/** 로그인된 사이트 하나: `preview` 설정과, `entries.get`이 돌려줄 초안(함수면 그것을 부른다). */
function previewSite(preview: MontiConfig["preview"], entry: object | (() => Promise<unknown>)) {
	const getEntry = typeof entry === "function" ? (entry as () => Promise<unknown>) : async () => entry;
	const { monti, ...calls } = fakeMonti(async () => SIGNED_IN, { preview, getEntry });
	return { handlers: adminRoute(monti), ...calls };
}

const draftOf = (over: object = {}) => ({ id: ID, collection: "post", locale: "ko", slug: "hello", ...over });

/** 세션 쿠키를 실은 미리보기 진입 요청. */
const enter = (query: string, cookie = "monti_session=valid-token") =>
	new Request(`https://site.example/api/preview?${query}`, { headers: { cookie } });

/** 응답마다 상태와, 저장하지 말라는 표시가 있는지. */
const refusals = (responses: Response[]) =>
	responses.map(({ status, headers }) => [status, headers.get("cache-control")?.includes("no-store")]);

describe("adminRoute 핵심 요구사항", () => {
	it("ADM-NXT-1 라우트 핸들러 생성 시 네 가지 HTTP 메서드 핸들러를 반환한다", () => {
		const handlers = adminRoute(fakeMonti().monti);
		// ADM-NXT-1.1
		expect(Object.keys(handlers)).toEqual(["GET", "POST", "PATCH", "DELETE"]);
	});

	it("ADM-NXT-2 일반 API 요청은 인증 쿠키와 함께 HTTP 핸들러로 위임되어 실제 응답을 돌려준다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/schema", { headers: { cookie: "monti_session=valid-token" } }),
		);
		// ADM-NXT-2.1
		expect(response.status).toBe(200);
		// ADM-NXT-2.2
		expect(await response.json()).toEqual({ locales: ["ko"], collections: {} });
	});

	it("ADM-NXT-3 로그인된 관리자가 안전한 경로로 미리보기에 진입하면 초안 모드를 켜고 해당 경로로 임시 이동한다", async () => {
		const { monti, sessionGet } = fakeMonti();
		const handlers = adminRoute(monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview?path=%2Fposts%2F%ED%95%9C%EA%B8%80%3Ftab%3D1", {
				headers: { cookie: "monti_session=valid-token" },
			}),
		);
		// ADM-NXT-3.1
		expect(sessionGet).toHaveBeenCalledWith({ token: "valid-token" });
		// ADM-NXT-3.2
		expect(draft.enable).toHaveBeenCalledOnce();
		// ADM-NXT-3.3
		expect(statusAndHeader(response, "location")).toEqual([307, "/posts/%ED%95%9C%EA%B8%80?tab=1"]);
		// ADM-NXT-3.4
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-4 커스텀 경로와 쿠키 이름을 지정하면 그 설정으로 미리보기 진입을 인증한다", async () => {
		const { monti, sessionGet } = fakeMonti();
		const handlers = adminRoute(monti, { basePath: "/cms/api/", cookie: { name: "custom_sess" } });
		const response = await handlers.GET(
			new Request("https://site.example/cms/api/preview?path=/posts/a", {
				headers: { cookie: "a=1; custom_sess=tok=1=2; b=3" },
			}),
		);
		// ADM-NXT-4.1
		expect(sessionGet).toHaveBeenCalledWith({ token: "tok=1=2" });
		// ADM-NXT-4.2
		expect(draft.enable).toHaveBeenCalledOnce();
		// ADM-NXT-4.3
		expect(statusAndHeader(response, "location")).toEqual([307, "/posts/a"]);
	});

	it("ADM-NXT-5 미리보기 종료를 요청하면 초안 모드를 끄고 지정한 경로로 임시 이동한다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(new Request("https://site.example/api/preview/exit?path=/posts/a"));
		// ADM-NXT-5.1
		expect(draft.disable).toHaveBeenCalledOnce();
		// ADM-NXT-5.2
		expect(statusAndHeader(response, "location")).toEqual([307, "/posts/a"]);
		// ADM-NXT-5.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-6 미리보기 종료에 경로가 없으면 같은 출처의 이전 페이지로 돌아간다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview/exit", {
				headers: { referer: "https://site.example/posts/a?page=2" },
			}),
		);
		// ADM-NXT-6.1
		expect(draft.disable).toHaveBeenCalled();
		// ADM-NXT-6.2
		expect(statusAndHeader(response, "location")).toEqual([307, "/posts/a?page=2"]);
	});

	it("ADM-NXT-7 미리보기 종료에 경로가 없고 이전 페이지가 다른 출처이면 첫 페이지로 돌아간다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview/exit", { headers: { referer: "https://evil.example/phish" } }),
		);
		// ADM-NXT-7.1
		expect(draft.disable).toHaveBeenCalled();
		// ADM-NXT-7.2
		expect(statusAndHeader(response, "location")).toEqual([307, "/"]);
	});

	it("ADM-NXT-65 로그인된 관리자가 id와 locale로 미리보기에 진입하면 문자열 패턴의 정확한 토큰만 인코딩 치환해 초안 모드를 켜고 이동한다", async () => {
		const { handlers, sessionGet, entriesGet } = previewSite(
			{ post: "/:locale/posts/:slug/:id_extra/:id" },
			draftOf({ locale: "en$%20US", slug: "hello-post" }),
		);
		const response = await handlers.GET(enter(`id=${ID}&locale=en%24%2520US`));
		// ADM-NXT-65.1
		expect([sessionGet.mock.calls, entriesGet.mock.calls]).toEqual([
			[[{ token: "valid-token" }]],
			[[{ id: ID, locale: "en$%20US", draft: true }]],
		]);
		// ADM-NXT-65.2
		expect(draft.enable).toHaveBeenCalledOnce();
		// ADM-NXT-65.3
		expect(statusAndHeader(response, "location")).toEqual([307, `/en%24%2520US/posts/hello-post/:id_extra/${ID}`]);
		// ADM-NXT-65.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-66 컬렉션에 preview 함수가 설정된 경우 초안을 넘겨 반환된 경로로 초안 모드를 켜고 이동한다", async () => {
		const entry = draftOf();
		const post = vi.fn(({ slug }: { slug: string | null }) => `/posts/${slug}`);
		const response = await previewSite({ post }, entry).handlers.GET(enter(`id=${ID}&locale=ko`));
		// ADM-NXT-66.1
		expect(post).toHaveBeenCalledWith(entry);
		// ADM-NXT-66.2
		expect(draft.enable).toHaveBeenCalledOnce();
		// ADM-NXT-66.3
		expect(statusAndHeader(response, "location")).toEqual([307, "/posts/hello"]);
		// ADM-NXT-66.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});
});

describe("adminRoute 경계 · 방어 검증", () => {
	it("ADM-NXT-8 세션 쿠키 없이 미리보기 진입을 요청하면 초안 모드를 켜지 않고 거절한다", async () => {
		const { monti, sessionGet } = fakeMonti();
		const handlers = adminRoute(monti);
		const response = await handlers.GET(new Request("https://site.example/api/preview?path=/posts/a"));
		// ADM-NXT-8.1
		expect(response.status).toBe(401);
		// ADM-NXT-8.2
		expect(sessionGet).not.toHaveBeenCalled();
		// ADM-NXT-8.3
		expect(draft.enable).not.toHaveBeenCalled();
		// ADM-NXT-8.4
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-9 만료된 세션 쿠키로 미리보기 진입을 요청하면 초안 모드를 켜지 않고 거절한다", async () => {
		const handlers = adminRoute(fakeMonti(async () => SIGNED_OUT).monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview?path=/posts/a", {
				headers: { cookie: "monti_session=expired-secret-token" },
			}),
		);
		// ADM-NXT-9.1
		expect(response.status).toBe(401);
		// ADM-NXT-9.2
		expect(draft.enable).not.toHaveBeenCalled();
		// ADM-NXT-9.3
		expect(await response.text()).not.toContain("expired-secret-token");
		// ADM-NXT-9.4
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-10 미리보기 진입의 세션 확인 중 오류가 나면 초안 모드를 켜지 않고 비밀과 원문을 숨긴 채 실패한다", async () => {
		const { monti } = fakeMonti(async () => {
			throw new Error("db-secret-dsn");
		});
		const handlers = adminRoute(monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview?path=/posts/a", {
				headers: { cookie: "monti_session=live-secret-token" },
			}),
		);
		const body = await response.text();
		// ADM-NXT-10.1
		expect(response.status).toBe(500);
		// ADM-NXT-10.2
		expect(draft.enable).not.toHaveBeenCalled();
		// ADM-NXT-10.3
		expect(body).not.toMatch(/live-secret-token|db-secret-dsn/);
		// ADM-NXT-10.4
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-11 교차 사이트 탐색으로 미리보기 진입을 요청하면 초안 모드를 켜지 않고 거절한다", async () => {
		const { monti, sessionGet } = fakeMonti();
		const handlers = adminRoute(monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview?path=/posts/a", {
				headers: { cookie: "monti_session=valid", "sec-fetch-site": "cross-site" },
			}),
		);
		// ADM-NXT-11.1
		expect(response.status).toBe(403);
		// ADM-NXT-11.2
		expect(sessionGet).not.toHaveBeenCalled();
		// ADM-NXT-11.3
		expect(draft.enable).not.toHaveBeenCalled();
		// ADM-NXT-11.4
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-12 교차 사이트 탐색으로 미리보기 종료를 요청하면 초안 모드를 끄지 않고 거절한다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview/exit?path=/posts/a", {
				headers: { "sec-fetch-site": "cross-site" },
			}),
		);
		// ADM-NXT-12.1
		expect(response.status).toBe(403);
		// ADM-NXT-12.2
		expect(draft.disable).not.toHaveBeenCalled();
		// ADM-NXT-12.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-13 프로토콜 상대 외부 주소로는 미리보기에 진입할 수 없다", async () => {
		const { monti, sessionGet } = fakeMonti();
		const handlers = adminRoute(monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview?path=//evil.example/a", {
				headers: { cookie: "monti_session=valid" },
			}),
		);
		// ADM-NXT-13.1
		expect(response.status).toBe(400);
		// ADM-NXT-13.2
		expect(sessionGet).not.toHaveBeenCalled();
		// ADM-NXT-13.3
		expect(draft.enable).not.toHaveBeenCalled();
		// ADM-NXT-13.4
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-14 정규화 뒤 이중 슬래시가 되는 경로로는 미리보기에 진입할 수 없다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview?path=/.//evil.example/a", {
				headers: { cookie: "monti_session=valid" },
			}),
		);
		// ADM-NXT-14.1
		expect(response.status).toBe(400);
		// ADM-NXT-14.2
		expect(draft.enable).not.toHaveBeenCalled();
	});

	it("ADM-NXT-15 제어 문자가 포함된 경로로는 미리보기에 진입할 수 없다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview?path=%2Fposts%2Fa%0D%0ASet-Cookie%3Ax%3D1", {
				headers: { cookie: "monti_session=valid" },
			}),
		);
		// ADM-NXT-15.1
		expect(response.status).toBe(400);
		// ADM-NXT-15.2
		expect(draft.enable).not.toHaveBeenCalled();
	});

	it("ADM-NXT-16 역슬래시가 포함된 경로로는 미리보기에 진입할 수 없다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview?path=%2F%5Cevil.example%2Fa", {
				headers: { cookie: "monti_session=valid" },
			}),
		);
		// ADM-NXT-16.1
		expect(response.status).toBe(400);
		// ADM-NXT-16.2
		expect(draft.enable).not.toHaveBeenCalled();
	});

	it("ADM-NXT-17 미리보기 종료의 이전 페이지가 미리보기 진입 주소를 가리키면 첫 페이지로 돌아간다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview/exit", {
				headers: { referer: "https://site.example/api/preview?path=/posts/a" },
			}),
		);
		// ADM-NXT-17.1
		expect(draft.disable).toHaveBeenCalled();
		// ADM-NXT-17.2
		expect(statusAndHeader(response, "location")).toEqual([307, "/"]);
	});

	it("ADM-NXT-18 미리보기 종료의 명시 경로가 미리보기 종료 주소를 가리키면 첫 페이지로 돌아간다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(new Request("https://site.example/api/preview/exit?path=/api/preview/exit"));
		// ADM-NXT-18.1
		expect(draft.disable).toHaveBeenCalled();
		// ADM-NXT-18.2
		expect(statusAndHeader(response, "location")).toEqual([307, "/"]);
	});

	it("ADM-NXT-19 미리보기 종료의 명시 경로가 외부 주소이면 안전한 이전 페이지가 있어도 첫 페이지로 돌아간다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview/exit?path=//evil.example/x", {
				headers: { referer: "https://site.example/posts/a" },
			}),
		);
		// ADM-NXT-19.1
		expect(draft.disable).toHaveBeenCalled();
		// ADM-NXT-19.2
		expect(statusAndHeader(response, "location")).toEqual([307, "/"]);
		// ADM-NXT-19.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-20 미리보기 진입 경로에 POST로 요청하면 초안 모드를 켜지 않고 거절한다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.POST(
			new Request("https://site.example/api/preview?path=/posts/a", {
				method: "POST",
				headers: { cookie: "monti_session=valid" },
			}),
		);
		// ADM-NXT-20.1
		expect(statusAndHeader(response, "allow")).toEqual([405, "GET"]);
		// ADM-NXT-20.2
		expect(draft.enable).not.toHaveBeenCalled();
		// ADM-NXT-20.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-21 미리보기 종료 경로에 POST로 요청하면 초안 모드를 끄지 않고 거절한다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.POST(new Request("https://site.example/api/preview/exit", { method: "POST" }));
		// ADM-NXT-21.1
		expect(statusAndHeader(response, "allow")).toEqual([405, "GET"]);
		// ADM-NXT-21.2
		expect(draft.disable).not.toHaveBeenCalled();
		// ADM-NXT-21.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-22 미리보기 진입 경로에 PATCH로 요청하면 초안 모드를 켜지 않고 거절한다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.PATCH(
			new Request("https://site.example/api/preview?path=/posts/a", {
				method: "PATCH",
				headers: { cookie: "monti_session=valid" },
			}),
		);
		// ADM-NXT-22.1
		expect(statusAndHeader(response, "allow")).toEqual([405, "GET"]);
		// ADM-NXT-22.2
		expect(draft.enable).not.toHaveBeenCalled();
		// ADM-NXT-22.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-23 미리보기 종료 경로에 DELETE로 요청하면 초안 모드를 끄지 않고 거절한다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.DELETE(new Request("https://site.example/api/preview/exit", { method: "DELETE" }));
		// ADM-NXT-23.1
		expect(statusAndHeader(response, "allow")).toEqual([405, "GET"]);
		// ADM-NXT-23.2
		expect(draft.disable).not.toHaveBeenCalled();
		// ADM-NXT-23.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-24 미리보기 진입 경로에 자동 연결된 HEAD 요청이 와도 초안 모드를 켜지 않고 거절한다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(
			new Request("https://site.example/api/preview?path=/posts/a", {
				method: "HEAD",
				headers: { cookie: "monti_session=valid" },
			}),
		);
		// ADM-NXT-24.1
		expect(statusAndHeader(response, "allow")).toEqual([405, "GET"]);
		// ADM-NXT-24.2
		expect(draft.enable).not.toHaveBeenCalled();
		// ADM-NXT-24.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-25 미리보기 종료 경로에 자동 연결된 HEAD 요청이 와도 초안 모드를 끄지 않고 거절한다", async () => {
		const handlers = adminRoute(fakeMonti().monti);
		const response = await handlers.GET(new Request("https://site.example/api/preview/exit", { method: "HEAD" }));
		// ADM-NXT-25.1
		expect(statusAndHeader(response, "allow")).toEqual([405, "GET"]);
		// ADM-NXT-25.2
		expect(draft.disable).not.toHaveBeenCalled();
		// ADM-NXT-25.3
		expect(response.headers.get("cache-control")).toContain("no-store");
	});

	it("ADM-NXT-26 루트 경로 설정과 끝 슬래시가 붙은 미리보기 주소도 정상 처리한다", async () => {
		const handlers = adminRoute(fakeMonti().monti, { basePath: "/" });
		const response = await handlers.GET(
			new Request("https://site.example/preview/?path=/posts/a", { headers: { cookie: "monti_session=valid" } }),
		);
		// ADM-NXT-26.1
		expect(draft.enable).toHaveBeenCalled();
		// ADM-NXT-26.2
		expect(statusAndHeader(response, "location")).toEqual([307, "/posts/a"]);
	});

	it("ADM-NXT-27 빈 문자열 루트 설정으로도 미리보기 진입을 처리한다", async () => {
		const handlers = adminRoute(fakeMonti().monti, { basePath: "" });
		const response = await handlers.GET(
			new Request("https://site.example/preview?path=/posts/a", { headers: { cookie: "monti_session=valid" } }),
		);
		// ADM-NXT-27.1
		expect(draft.enable).toHaveBeenCalled();
		// ADM-NXT-27.2
		expect(statusAndHeader(response, "location")).toEqual([307, "/posts/a"]);
	});

	it("ADM-NXT-28 접두사만 같은 다른 경로는 미리보기 진입으로 처리하지 않는다", async () => {
		const handlers = adminRoute(fakeMonti().monti, { basePath: "/api" });
		const response = await handlers.GET(
			new Request("https://site.example/api2/preview?path=/posts/a", { headers: { cookie: "monti_session=valid" } }),
		);
		// ADM-NXT-28.1
		expect(response.status).toBe(404);
		// ADM-NXT-28.2
		expect(draft.enable).not.toHaveBeenCalled();
	});

	it("ADM-NXT-29 안전하지 않은 쿠키 옵션으로 라우트 핸들러를 만들면 생성 시 바로 거절한다", () => {
		const { monti } = fakeMonti();
		// ADM-NXT-29.1
		expect(() => adminRoute(monti, { cookie: { sameSite: "none", secure: false } })).toThrow("쿠키 설정이 잘못되었다");
	});

	it("ADM-NXT-67 path와 id·locale을 섞어 보내거나 필수 쿼리가 비어 있으면 세션 조회와 초안 모드 활성화 없이 400으로 거절한다", async () => {
		const { handlers, sessionGet, entriesGet } = previewSite({ post: "/posts/:slug" }, draftOf());
		const queries = [
			`path=/posts/a&id=${ID}&locale=ko`,
			"path=/posts/a&locale=ko",
			`id=${ID}`,
			"locale=ko",
			"id=&locale=ko",
			`id=${ID}&locale=`,
		];
		const responses = await Promise.all(queries.map((query) => handlers.GET(enter(query))));
		// ADM-NXT-67.1
		expect(refusals(responses)).toEqual(Array(6).fill([400, true]));
		// ADM-NXT-67.2
		expect([sessionGet, entriesGet, draft.enable].map(({ mock }) => mock.calls.length)).toEqual([0, 0, 0]);
	});

	it("ADM-NXT-68 id와 locale 진입 시 세션이 없거나 유효하지 않으면 글 조회나 초안 모드 활성화 없이 401로 거절한다", async () => {
		const { monti, entriesGet } = fakeMonti(async () => SIGNED_OUT, { preview: { post: "/posts/:slug" } });
		const { GET } = adminRoute(monti);
		const responses = [
			await GET(new Request(`https://site.example/api/preview?id=${ID}&locale=ko`)),
			await GET(enter(`id=${ID}&locale=ko`, "monti_session=expired")),
		];
		// ADM-NXT-68.1
		expect(refusals(responses)).toEqual([
			[401, true],
			[401, true],
		]);
		// ADM-NXT-68.2
		expect([entriesGet, draft.enable].map(({ mock }) => mock.calls.length)).toEqual([0, 0]);
	});

	it("ADM-NXT-69 글이 없거나 해당 컬렉션에 preview가 설정되지 않았으면 초안 모드를 켜지 않고 404로 거절한다", async () => {
		const missing = async () => {
			throw new MontiError("NOT_FOUND", "글이 없다");
		};
		const sites = [
			previewSite({ post: "/posts/:slug" }, missing),
			previewSite({ memo: "/notes/:slug" }, draftOf()),
			previewSite({ post: "/posts/:slug" }, draftOf({ collection: "toString" })),
		];
		const responses = await Promise.all(sites.map(({ handlers }) => handlers.GET(enter(`id=${ID}&locale=ko`))));
		// ADM-NXT-69.1
		expect(refusals(responses)).toEqual(Array(3).fill([404, true]));
		// ADM-NXT-69.2
		expect(draft.enable).not.toHaveBeenCalled();
	});

	it("ADM-NXT-70 슬러그 누락·점 세그먼트·빈 결과·외부 주소·미리보기 자기참조 경로는 초안 모드를 켜지 않고 400으로 거절한다", async () => {
		const slugless = previewSite({ post: "/posts/:slug" }, draftOf({ slug: null }));
		const dotted = ["..", "."].map((locale) => previewSite({ post: "/:locale/posts/:slug" }, draftOf({ locale })));
		const returned = [
			null,
			"https://evil.example/x",
			"/api/preview?path=/",
			"/api/preview/exit",
			"/api//preview/exit",
			"/x/../api/preview",
		].map((path) => previewSite({ post: () => path }, draftOf()));
		const sites = [slugless, ...dotted, ...returned];
		const responses = await Promise.all(sites.map(({ handlers }) => handlers.GET(enter(`id=${ID}&locale=ko`))));
		// ADM-NXT-70.1
		expect(refusals(responses)).toEqual(Array(9).fill([400, true]));
		// ADM-NXT-70.2
		expect(draft.enable).not.toHaveBeenCalled();
	});

	it("회귀: 미리보기 주소로 되돌아오는 ?path=는 세션을 확인하지 않고 400으로 거절한다", async () => {
		const { sessionGet, handlers } = previewSite({}, draftOf());
		const paths = [
			"/api/preview",
			"/api/preview/exit",
			"/api//preview/exit",
			"/x/../api/preview?path=/",
			"/api//preview/",
		];
		const responses = await Promise.all(paths.map((path) => handlers.GET(enter(`path=${encodeURIComponent(path)}`))));
		expect(refusals(responses)).toEqual(Array(paths.length).fill([400, true]));
		expect(sessionGet).not.toHaveBeenCalled();
		expect(draft.enable).not.toHaveBeenCalled();
	});

	it("ADM-NXT-71 entries.get 조회 오류나 preview 함수 예외가 나면 알맞은 상태 코드로 응답하고 내부 원문을 숨긴 채 초안 모드를 켜지 않는다", async () => {
		const throwing = (error: Error) => () => {
			throw error;
		};
		const get = ({ handlers }: ReturnType<typeof previewSite>) => handlers.GET(enter(`id=${ID}&locale=ko`));
		const badId = await get(
			previewSite({ post: "/posts/:slug" }, async () => throwing(new MontiError("BAD_REQUEST", "잘못된 id"))()),
		);
		const broken = [
			await get(previewSite({ post: "/posts/:slug" }, async () => throwing(new Error("secret-db-err"))())),
			await get(previewSite({ post: throwing(new Error("secret-preview-boom")) }, draftOf())),
		];
		const bodies = await Promise.all(broken.map((response) => response.text()));
		// ADM-NXT-71.1
		expect(refusals([badId])).toEqual([[400, true]]);
		// ADM-NXT-71.2
		expect(refusals(broken)).toEqual([
			[500, true],
			[500, true],
		]);
		// ADM-NXT-71.2
		expect(bodies.join()).not.toMatch(/secret-db-err|secret-preview-boom/);
		// ADM-NXT-71.3
		expect(draft.enable).not.toHaveBeenCalled();
	});
});
