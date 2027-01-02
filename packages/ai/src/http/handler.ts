import { MontiError } from "@monti-cms/core";
import {
	matchRoute,
	parseCreateConversation,
	parseEmptyBody,
	parseKeyIdQuery,
	parseRunBody,
	parseUpdateSettings,
	rejectQuery,
} from "./input";
import {
	errorResponse,
	jsonResponse,
	methodNotAllowedResponse,
	noContentResponse,
	normalizeBasePath,
	readCookie,
	resolveCookieName,
	sseResponse,
} from "./protocol";
import type { AiHttpHandler, AiHttpHandlerOptions, RouteName } from "./types";

interface HandlerContext {
	ai: AiHttpHandlerOptions["ai"];
	monti: AiHttpHandlerOptions["monti"];
	basePath: string;
	cookieName: string;
}

/**
 * `@monti-cms/ai`의 Web Standard HTTP·SSE 핸들러를 만든다. 잘못된 `basePath`나 `cookie.name`은 생성 시 즉시 거절한다.
 */
export function createAiHttpHandler(options: AiHttpHandlerOptions): AiHttpHandler {
	const context: HandlerContext = {
		ai: options.ai,
		monti: options.monti,
		basePath: normalizeBasePath(options.basePath),
		cookieName: resolveCookieName(options.cookie),
	};
	const onError: NonNullable<AiHttpHandlerOptions["onError"]> = options.onError ?? ((event) => console.error(event));
	return async function handle(request: Request): Promise<Response> {
		let operation: RouteName | null = null;
		try {
			const url = new URL(request.url);
			const matched = matchRoute(context.basePath, request.method, url.pathname);
			if (matched.kind === "not_found") throw new MontiError("NOT_FOUND", "찾을 수 없는 경로입니다");
			if (matched.kind === "method_not_allowed") return methodNotAllowedResponse(matched.allow);
			operation = matched.name;
			await authenticate(context, request);
			return await dispatch(context.ai, matched.name, matched.id, url.searchParams, request);
		} catch (error) {
			const response = errorResponse(error);
			if (response.status === 500) {
				// 고정 라우트 이름만 기록해 공급자 오류·대화 내용을 숨긴다. 기록 실패나 지연은 응답과 분리한다.
				const failedOperation = operation;
				void Promise.resolve()
					.then(() => onError({ handler: "ai-http", code: "INTERNAL_ERROR", operation: failedOperation }))
					.catch(() => undefined);
			}
			return response;
		}
	};
}

/** 세션 쿠키 토큰을 `monti.session.get`으로 확인한다. 없거나 유효하지 않으면 `401`이다. */
async function authenticate(context: HandlerContext, request: Request): Promise<void> {
	const token = readCookie(request.headers.get("cookie"), context.cookieName);
	if (token === undefined || token === "") throw new MontiError("UNAUTHORIZED", "인증이 필요합니다");
	const { admin } = await context.monti.session.get({ token });
	if (admin === null) throw new MontiError("UNAUTHORIZED", "세션이 유효하지 않습니다");
}

async function dispatch(
	ai: AiHttpHandlerOptions["ai"],
	name: RouteName,
	id: string | undefined,
	query: URLSearchParams,
	request: Request,
): Promise<Response> {
	if (name === "models.list") {
		const keyId = parseKeyIdQuery(query);
		return jsonResponse(200, await ai.models.list({ keyId, signal: request.signal }));
	}
	rejectQuery(query);
	if (name === "settings.get") return jsonResponse(200, await ai.settings.get());
	if (name === "settings.update")
		return jsonResponse(200, await ai.settings.update(await parseUpdateSettings(request)));
	if (name === "run") return sseResponse(await ai.run({ ...(await parseRunBody(request)), signal: request.signal }));
	return dispatchConversation(ai, name, id ?? "", request);
}

async function dispatchConversation(
	ai: AiHttpHandlerOptions["ai"],
	name: "conversations.list" | "conversations.create" | "conversations.get" | "conversations.delete",
	id: string,
	request: Request,
): Promise<Response> {
	if (name === "conversations.list") return jsonResponse(200, await ai.conversations.list());
	if (name === "conversations.create") {
		return jsonResponse(201, await ai.conversations.create(await parseCreateConversation(request)));
	}
	if (name === "conversations.get") return jsonResponse(200, await ai.conversations.get({ id }));
	await parseEmptyBody(request);
	await ai.conversations.delete({ id });
	return noContentResponse();
}
