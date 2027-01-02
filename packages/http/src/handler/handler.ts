import { type Monti, MontiError } from "@monti-cms/core";
import { readCookie, resolveCookie } from "../protocol/cookie";
import { errorResponse, methodNotAllowedResponse, successResponse } from "../protocol/response";
import type { HttpHandler, HttpHandlerOptions, ResolvedCookie, SuccessStatus } from "../protocol/types";
import { parseInput } from "../routing/input";
import { createRouteTable, matchRoute } from "../routing/match";
import type { RouteMatch, RouteOperation, RouteTable } from "../routing/types";
import { authorize, cookieOutcome, withToken } from "./auth";

/** 한 핸들러가 모든 요청에 쓰는 것. */
interface HandlerContext {
	monti: Monti;
	table: RouteTable;
	cookie: ResolvedCookie;
}

/**
 * `monti`의 모든 공개 Operation을 REST로 여는 표준 `(request) => Promise<Response>` 핸들러. 쿠키 옵션이 잘못되었으면
 * (`sameSite: "none"`과 `secure: false`) 만들 때 오류를 던진다.
 */
export function createHttpHandler(monti: Monti, options: HttpHandlerOptions = {}): HttpHandler {
	const context: HandlerContext = {
		monti,
		table: createRouteTable(monti.spec(), options.basePath ?? "/api"),
		cookie: resolveCookie(options.cookie),
	};
	const onError: NonNullable<HttpHandlerOptions["onError"]> = options.onError ?? ((event) => console.error(event));
	return async function handle(request: Request): Promise<Response> {
		let operation: string | null = null;
		try {
			const result = matchRoute(context.table, request.method, new URL(request.url).pathname);
			if (result.kind === "not_found") throw new MontiError("NOT_FOUND", "찾을 수 없는 경로다");
			if (result.kind === "method_not_allowed") return methodNotAllowedResponse(result.allow);
			operation = result.operation.name;
			return await run(context, result, request);
		} catch (error) {
			const response = errorResponse(error);
			if (response.status === 500) {
				// 등록 이름만 쓴다. 플러그인 이름의 제어 문자나 지나치게 긴 이름도 기록하지 않는다.
				const safeOperation =
					operation !== null && /^[A-Za-z0-9_-]{1,64}\.[A-Za-z0-9_-]{1,64}$/.test(operation) ? operation : null;
				// 기록 실패나 지연은 이미 만들어진 오류 응답에 영향을 주지 않는다.
				void Promise.resolve()
					.then(() => onError({ handler: "http", code: "INTERNAL_ERROR", operation: safeOperation }))
					.catch(() => undefined);
			}
			return response;
		}
	};
}

/** 세션 인증 → 입력 해석 → 실행 → 쿠키 후처리 순서로 매칭된 Operation을 처리한다. */
async function run(context: HandlerContext, match: RouteMatch, request: Request): Promise<Response> {
	const { operation } = match;
	const token = readCookie(request.headers.get("cookie"), context.cookie.name);
	await authorize(context.monti, operation.name, token);
	const { input, dryRun } = await parseInput(match, request);
	if (operation.name === "session.get" && token === undefined) return successResponse(200, { admin: null });
	const output = await execute(context.monti, operation, withToken(operation.name, input, token), dryRun);
	const isHttps = new URL(request.url).protocol === "https:";
	const { body, setCookie } = cookieOutcome(operation.name, output, { cookie: context.cookie, isHttps, dryRun });
	return successResponse(statusOf(operation, output), body, setCookie);
}

/** 시험 실행이면 `monti.dryRun` 안에서, 아니면 바로 Operation을 부른다. */
function execute(monti: Monti, operation: RouteOperation, input: unknown, dryRun: boolean): Promise<unknown> {
	if (!dryRun) return call(monti, operation, input);
	return monti.dryRun((tx) => call(tx, operation, input));
}

/**
 * `client`(엔진, 또는 `dryRun`이 넘긴 쓰기 클라이언트)에서 `operation`을 `input`으로 부른다. 작업은 플러그인이 더한 것일
 * 수 있어 타입이 아니라 이름으로 찾는다. 이름은 `monti.spec()`에서 온 것이라 반드시 있다.
 */
function call(client: object, operation: RouteOperation, input: unknown): Promise<unknown> {
	return Reflect.get(Reflect.get(client, operation.resource), operation.action)(input);
}

/** 반환값이 없으면 `204`, 로그인 말고 생성(`create`)이면 `201`, 그 밖은 `200`. */
function statusOf(operation: RouteOperation, output: unknown): SuccessStatus {
	if (output === undefined) return 204;
	return operation.action === "create" && operation.name !== "session.create" ? 201 : 200;
}
