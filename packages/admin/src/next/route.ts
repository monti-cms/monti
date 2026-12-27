import type { Monti } from "@monti-cms/core";
import { createHttpHandler, type HttpErrorBody, type HttpHandler, type HttpHandlerOptions } from "@monti-cms/http";
import { draftMode } from "next/headers";
import { localPath } from "./local-path.ts";
import { readCookie, SESSION_COOKIE } from "./session-cookie.ts";

export type AdminRouteOptions = HttpHandlerOptions;

/** Next.js Route Handler 파일이 그대로 내보내는 메서드들. */
export type AdminRouteHandlers = Record<"GET" | "POST" | "PATCH" | "DELETE", HttpHandler>;

const NO_STORE = { "cache-control": "no-store" };

/** 거절 응답. 토큰이나 내부 오류의 원문은 싣지 않는다. */
function refuse(status: number, code: string, message: string, headers: Record<string, string> = {}): Response {
	const body: HttpErrorBody = { error: { code, message } };
	return Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

function redirectTo(path: string): Response {
	return new Response(null, { status: 307, headers: { ...NO_STORE, location: path } });
}

/** `pathname`이 미리보기 진입(`<base>/preview`)인지 종료(`<base>/preview/exit`)인지. 끝 슬래시 하나는 봐준다. */
function previewAction(pathname: string, base: string): "enter" | "exit" | null {
	const path = pathname.replace(/\/$/, "");
	if (path === `${base}/preview`) return "enter";
	return path === `${base}/preview/exit` ? "exit" : null;
}

/** 로그인된 관리자면 초안 모드를 켜고 `?path=`로 보낸다. */
async function enterPreview(monti: Monti, cookieName: string, request: Request, url: URL): Promise<Response> {
	const path = localPath(url.searchParams.get("path") ?? "");
	if (path === null) return refuse(400, "BAD_REQUEST", "미리보기로 열 수 없는 경로다");
	const token = readCookie(request.headers.get("cookie"), cookieName);
	if (token === undefined) return refuse(401, "UNAUTHORIZED", "로그인이 필요하다");
	try {
		const { admin } = await monti.session.get({ token });
		if (admin === null) return refuse(401, "UNAUTHORIZED", "로그인이 필요하다");
	} catch {
		return refuse(500, "INTERNAL_ERROR", "서버 내부 오류가 발생했다");
	}
	(await draftMode()).enable();
	return redirectTo(path);
}

/** 같은 출처에서 왔으면 그 페이지의 경로. */
function refererPath(request: Request, origin: string): string | null {
	const referer = request.headers.get("referer");
	if (referer === null || !URL.canParse(referer)) return null;
	const from = new URL(referer);
	return from.origin === origin ? localPath(`${from.pathname}${from.search}`) : null;
}

/** 초안 모드를 끄고 `?path=`로, 없으면 보던 페이지로 돌려보낸다. 안전하지 않거나 미리보기 주소로 되돌아오는 경로는 `/`로 바꾼다. */
async function exitPreview(base: string, request: Request, url: URL): Promise<Response> {
	(await draftMode()).disable();
	const asked = url.searchParams.get("path");
	const path = asked === null ? refererPath(request, url.origin) : localPath(asked);
	if (path === null || previewAction(new URL(path, url).pathname, base) !== null) return redirectTo("/");
	return redirectTo(path);
}

/**
 * 관리자 API를 Next.js Route Handler(`app/api/[...path]/route.ts`)로 연다. 미리보기를 켜고 끄는 두 주소만 여기서 처리하고
 * 나머지는 `@monti-cms/http`가 맡는다. 쿠키 옵션이 잘못되었으면 만들 때 오류를 던진다.
 */
export function adminRoute(monti: Monti, options: AdminRouteOptions = {}): AdminRouteHandlers {
	const api = createHttpHandler(monti, options);
	const base = (options.basePath ?? "/api").replace(/\/$/, "");
	const cookieName = options.cookie?.name ?? SESSION_COOKIE;
	async function handle(request: Request): Promise<Response> {
		const url = new URL(request.url);
		const action = previewAction(url.pathname, base);
		if (action === null) return api(request);
		// Next.js는 `HEAD`를 `GET` 핸들러로 보낸다. 주소를 훑기만 하는 요청이 초안 모드를 바꾸지 않게 한다.
		if (request.method.toUpperCase() !== "GET")
			return refuse(405, "METHOD_NOT_ALLOWED", "허용되지 않은 메서드다", { allow: "GET" });
		if (request.headers.get("sec-fetch-site") === "cross-site")
			return refuse(403, "FORBIDDEN", "다른 사이트에서 미리보기를 켜거나 끌 수 없다");
		return action === "enter" ? enterPreview(monti, cookieName, request, url) : exitPreview(base, request, url);
	}
	return { GET: handle, POST: handle, PATCH: handle, DELETE: handle };
}
