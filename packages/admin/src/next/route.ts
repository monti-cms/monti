import type { Monti, PreviewEntry, PreviewTarget } from "@monti-cms/core";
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

/** `pathname`이 미리보기 진입(`<base>/preview`)인지 종료(`<base>/preview/exit`)인지. Next.js처럼 이어진 슬래시는 하나로, 끝 슬래시는 없는 것으로 본다. */
function previewAction(pathname: string, base: string): "enter" | "exit" | null {
	const path = pathname.replace(/\/{2,}/g, "/").replace(/\/$/, "");
	if (path === `${base}/preview`) return "enter";
	return path === `${base}/preview/exit` ? "exit" : null;
}

const badPath = () => refuse(400, "BAD_REQUEST", "미리보기로 열 수 없는 경로다");
const internalError = () => refuse(500, "INTERNAL_ERROR", "서버 내부 오류가 발생했다");

/** 초안 모드를 바꾼 뒤 보낼 이 사이트의 경로. 안전하지 않거나 미리보기 주소로 되돌아오면 `null`이다. */
function pagePath(value: string, base: string, url: URL): string | null {
	const path = localPath(value);
	return path === null || previewAction(new URL(path, url).pathname, base) !== null ? null : path;
}

/** 미리보기로 열 것: 경로(`?path=`)이거나 글의 한 언어(`?id=&locale=`). 둘을 섞었거나 빠진 값이 있으면 `null`이다. */
function previewQuery(base: string, url: URL): { path: string } | { id: string; locale: string } | null {
	const { searchParams } = url;
	const id = searchParams.get("id");
	const locale = searchParams.get("locale");
	if (id === null && locale === null) {
		const path = pagePath(searchParams.get("path") ?? "", base, url);
		return path === null ? null : { path };
	}
	return id && locale && !searchParams.has("path") ? { id, locale } : null;
}

/** 경로 패턴에서 글의 값으로 바꾸는 자리. `:id_extra`처럼 이름이 더 긴 것은 자리가 아니다. */
const PATTERN_TOKEN = /:(id|locale|slug)\b/g;

/** 경로 패턴의 자리를 글의 값으로 채운다. 쓸 값이 없거나, 경로를 거슬러 올라가는 `.` · `..`이면 `null`이다. */
function fillPattern(pattern: string, { id, locale, slug }: PreviewEntry): string | null {
	const values: Record<string, string> = { id, locale, slug: slug ?? "" };
	const used = [...pattern.matchAll(PATTERN_TOKEN)].map(([, name]) => values[name]);
	if (used.some((value) => ["", ".", ".."].includes(value))) return null;
	return pattern.replace(PATTERN_TOKEN, (_token, name) => encodeURIComponent(values[name]));
}

/** 설정이 정한 글의 주소. 이 사이트의 안전한 경로가 아니거나 미리보기 주소로 되돌아오면 `null`이다. */
function targetPath(target: PreviewTarget, entry: PreviewEntry, base: string, url: URL): string | null {
	return pagePath((typeof target === "string" ? fillPattern(target, entry) : target(entry)) ?? "", base, url);
}

/** 글을 읽지 못한 까닭의 거절 응답. 오류의 원문은 싣지 않는다. */
function refuseEntry(error: unknown): Response {
	const { code } = Object(error);
	if (code === "NOT_FOUND") return refuse(404, code, "글을 찾을 수 없다");
	if (code === "BAD_REQUEST") return refuse(400, code, "글을 가리키는 값이 잘못되었다");
	return internalError();
}

/** 글의 초안이 놓인 주소를 `config.preview`에서 찾는다. 찾지 못하면 거절 응답이다. */
async function entryPreviewPath(monti: Monti, base: string, url: URL, id: string, locale: string) {
	const entry = await monti.entries.get({ id, locale, draft: true }).catch(refuseEntry);
	if (entry instanceof Response) return entry;
	try {
		const { preview = {} } = await monti.config.get({});
		const target = Object.hasOwn(preview, entry.collection) ? preview[entry.collection] : undefined;
		if (target === undefined) return refuse(404, "NOT_FOUND", "미리보기 주소를 정하지 않은 컬렉션이다");
		return targetPath(target, entry, base, url) ?? badPath();
	} catch {
		return internalError();
	}
}

/** 로그인된 관리자면 초안 모드를 켜고 `?path=`나, `?id=&locale=`이 가리키는 글의 주소로 보낸다. */
async function enterPreview(
	monti: Monti,
	cookieName: string,
	base: string,
	request: Request,
	url: URL,
): Promise<Response> {
	const query = previewQuery(base, url);
	if (query === null) return badPath();
	const token = readCookie(request.headers.get("cookie"), cookieName);
	if (token === undefined) return refuse(401, "UNAUTHORIZED", "로그인이 필요하다");
	try {
		const { admin } = await monti.session.get({ token });
		if (admin === null) return refuse(401, "UNAUTHORIZED", "로그인이 필요하다");
	} catch {
		return internalError();
	}
	const path = "path" in query ? query.path : await entryPreviewPath(monti, base, url, query.id, query.locale);
	if (path instanceof Response) return path;
	(await draftMode()).enable();
	return redirectTo(path);
}

/** 같은 출처에서 왔으면 그 페이지의 경로. */
function refererPath(request: Request, origin: string): string | null {
	const referer = request.headers.get("referer");
	if (referer === null || !URL.canParse(referer)) return null;
	const from = new URL(referer);
	return from.origin === origin ? `${from.pathname}${from.search}` : null;
}

/** 초안 모드를 끄고 `?path=`로, 없으면 보던 페이지로 돌려보낸다. 안전하지 않거나 미리보기 주소로 되돌아오는 경로는 `/`로 바꾼다. */
async function exitPreview(base: string, request: Request, url: URL): Promise<Response> {
	(await draftMode()).disable();
	const asked = url.searchParams.get("path");
	return redirectTo(pagePath(asked ?? refererPath(request, url.origin) ?? "/", base, url) ?? "/");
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
		return action === "enter" ? enterPreview(monti, cookieName, base, request, url) : exitPreview(base, request, url);
	}
	return { GET: handle, POST: handle, PATCH: handle, DELETE: handle };
}
