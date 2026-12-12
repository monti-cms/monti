import type { Monti } from "@monti-cms/core";
import { errorFromResponse, HttpClientError } from "./error";
import { buildRequest, normalizeBaseUrl } from "./request";
import type { HttpCallOptions, HttpClient, HttpClientOptions, HttpFetch, RequestTarget } from "./types";

/** 클라이언트 인스턴스마다 고정되는 설정. */
interface ClientConfig {
	baseUrl: string;
	fetch: HttpFetch;
	credentials: RequestInit["credentials"];
	headers: HttpClientOptions["headers"];
}

/**
 * `@monti-cms/http` 서버 핸들러의 REST 규약을 호출하는 프레임워크 무관 HTTP 클라이언트.
 * `baseUrl`에 `?`나 `#`가 들어 있으면 생성 시 즉시 거절한다.
 */
export function createHttpClient<M extends object = Monti>(options: HttpClientOptions = {}): HttpClient<M> {
	const config: ClientConfig = {
		baseUrl: normalizeBaseUrl(options.baseUrl),
		fetch: options.fetch ?? defaultFetch,
		credentials: options.credentials ?? "same-origin",
		headers: options.headers,
	};
	const dryRun = createRootProxy(config, true, undefined);
	return createRootProxy(config, false, dryRun);
}

function defaultFetch(input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> {
	return globalThis.fetch(input, init);
}

/** 루트(또는 `dryRun`) Proxy: `then`·`symbol` 접근은 `undefined`, 리소스 이름은 리소스 Proxy를 돌려준다. */
function createRootProxy<T>(config: ClientConfig, dryRun: boolean, dryRunProxy: unknown): T {
	function get(_target: object, prop: string | symbol): unknown {
		if (typeof prop === "symbol" || prop === "then") return undefined;
		if (!dryRun && prop === "dryRun") return dryRunProxy;
		return createResourceProxy(config, prop, dryRun);
	}
	return new Proxy(Object.create(null), { get });
}

/** 한 리소스의 Proxy: `then`·`symbol` 접근은 `undefined`, 액션 이름은 호출 함수를 돌려준다. */
function createResourceProxy(config: ClientConfig, resource: string, dryRun: boolean): object {
	function get(_target: object, prop: string | symbol): unknown {
		if (typeof prop === "symbol" || prop === "then") return undefined;
		return actionCaller(config, { resource, action: prop, dryRun });
	}
	return new Proxy(Object.create(null), { get });
}

function actionCaller(config: ClientConfig, target: RequestTarget) {
	return function call(input?: unknown, options?: HttpCallOptions): Promise<unknown> {
		return invoke(config, target, input, options);
	};
}

/** 요청을 조립하고 `fetch`를 1회 실행해 응답을 해석한다. 네트워크·취소 오류는 감싸지 않고 그대로 전파한다. */
async function invoke(
	config: ClientConfig,
	target: RequestTarget,
	input: unknown,
	options?: HttpCallOptions,
): Promise<unknown> {
	const request = buildRequest(config.baseUrl, target, input);
	const headers = await buildHeaders(config.headers, options?.headers, request.body !== undefined);
	const init: RequestInit = { method: request.method, credentials: config.credentials, headers };
	if (request.body !== undefined) init.body = request.body;
	if (options?.signal !== undefined) init.signal = options.signal;
	const response = await config.fetch(request.url, init);
	return parseResponse(response);
}

/** 기본 헤더 위에 호출별 헤더를 대소문자 무관하게 덮어쓰고, JSON 본문 요청에서는 `content-type`을 최종 적용한다. */
async function buildHeaders(
	base: HttpClientOptions["headers"],
	override: HttpCallOptions["headers"],
	hasJsonBody: boolean,
): Promise<Headers> {
	const merged = new Headers();
	const resolvedBase = typeof base === "function" ? await base() : base;
	applyHeaders(merged, resolvedBase);
	applyHeaders(merged, override);
	if (hasJsonBody) merged.set("content-type", "application/json");
	return merged;
}

function applyHeaders(target: Headers, source: HttpCallOptions["headers"]): void {
	if (source === undefined) return;
	for (const [key, value] of new Headers(source).entries()) {
		target.set(key, value);
	}
}

async function parseResponse(response: Response): Promise<unknown> {
	if (!response.ok) throw await errorFromResponse(response);
	if (response.status === 204) return undefined;
	const text = await response.text();
	try {
		return JSON.parse(text);
	} catch {
		throw new HttpClientError(response.status, "INVALID_RESPONSE", "응답 본문이 올바른 JSON이 아니다");
	}
}
