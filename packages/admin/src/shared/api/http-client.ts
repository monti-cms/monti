import { createHttpClient, HttpClientError, type HttpClientOptions } from "@monti-cms/http/client";
import { type AdminCall, abortReasonOf, isAbortError, isAdminErrorCode } from "./call.ts";
import { type AdminClient, AdminClientError, isTransportFailure, transportFailure } from "./client.ts";

// 실제 서버에 붙는 어댑터: `@monti-cms/http/client`를 화면의 계약(`AdminClient`, `AdminCall`)에 맞추고 오류를 `AdminClientError`로 모은다.

/** `createHttpAdminClient` 옵션. `@monti-cms/http/client`의 것과 같다. */
export type HttpAdminClientOptions = HttpClientOptions;

/** 서버에 붙은 화면 클라이언트. 플러그인 리소스와 시험 실행은 `call`로 부른다. */
export type HttpAdminClient = AdminClient & { call: AdminCall };

type HttpOperation = (input?: unknown, options?: { signal?: AbortSignal }) => Promise<unknown>;
type HttpResources = Record<string, Record<string, HttpOperation>>;

/** 화면에 내놓는 리소스. 값이 아니라 키가 목록이고, `AdminClient`에 리소스가 늘면 컴파일 오류로 빠뜨림을 막는다. */
const RESOURCES: Record<keyof AdminClient, true> = {
	entries: true,
	folders: true,
	media: true,
	trash: true,
	schema: true,
	config: true,
	keys: true,
	templates: true,
	translationStatus: true,
	session: true,
};

/** 리소스나 작업으로 부를 수 없는 이름. Promise · 직렬화 · 문자열 변환이 찾는 속성과, 시험 실행의 자리(`dryRun`)다. */
const RESERVED_NAMES = new Set(["dryRun", "then", "toJSON", "toString", "valueOf"]);

/** 주소의 한 칸이 되지 못하는 이름. `.`과 `..`은 다른 경로로 풀린다. */
const PATH_NAMES = new Set(["", ".", ".."]);

function isCallable(name: string): boolean {
	return !PATH_NAMES.has(name) && !RESERVED_NAMES.has(name);
}

/** 본문이 JSON이 아니어도 상태만으로 화면이 쓰는 오류 코드가 정해지는 응답. */
const DOMAIN_STATUSES = new Set([400, 401, 403, 404, 409]);

/** 원문에 비밀값이 섞일 수 있는 오류 대신 화면에 주는 오류. */
function hiddenError(): AdminClientError {
	return new AdminClientError("INTERNAL_ERROR", "요청을 처리하지 못했어요");
}

/** 서버의 오류 규약(`{ error: { code, message } }`)대로 쓴 본문인지. */
function isErrorBody(text: string): boolean {
	try {
		const { code, message } = JSON.parse(text).error;
		return typeof code === "string" && typeof message === "string";
	} catch {
		return false;
	}
}

/**
 * 오류 응답을 HTTP 클라이언트에 넘기기 전에 거른다. 클라이언트는 JSON이 아닌 응답(프록시의 HTML 오류 페이지 등)에도 상태 코드로 메시지를
 * 지어내므로, 서버가 쓴 메시지와 헷갈리지 않게 여기서 가른다. 성공 응답의 본문은 읽지 않는다.
 */
function screened(custom: HttpClientOptions["fetch"]): NonNullable<HttpClientOptions["fetch"]> {
	return async (input, init) => {
		const send = custom ?? globalThis.fetch;
		let response: Response;
		try {
			response = await send(input, init);
		} catch (error) {
			if (isAbortError(error, init?.signal ?? undefined)) throw error;
			throw transportFailure();
		}
		if (response.ok) return response;
		// `text()`는 실행 환경에 따라 BOM을 두 개까지 벗겨, JSON이 아닌 본문도 JSON으로 읽힌다. 하나만 벗기도록 직접 푼다.
		const text = new TextDecoder().decode(await response.arrayBuffer());
		const isWritten = isErrorBody(text);
		if (!isWritten && !DOMAIN_STATUSES.has(response.status)) throw hiddenError();
		const { status, statusText, headers } = response;
		// 규약대로 쓰지 않은 본문은 비워 넘긴다. 클라이언트가 다시 읽으며 남은 BOM을 벗기면 다른 오류 코드로 읽힌다.
		return new Response(isWritten ? text : "", { status, statusText, headers });
	};
}

/** 화면이 받을 오류. 허용한 코드의 서버 오류만 내용을 옮기고, 나머지는 원문에 비밀값이 섞일 수 있어 고정 문구만 남긴다. */
function adminErrorOf(raw: unknown, signal?: AbortSignal): unknown {
	if (signal?.aborted) return abortReasonOf(signal);
	if (isAbortError(raw, signal) || isTransportFailure(raw)) return raw;
	if (raw instanceof HttpClientError && isAdminErrorCode(raw.code)) {
		return new AdminClientError(raw.code, raw.message, raw.details);
	}
	return hiddenError();
}

function connect(options: HttpAdminClientOptions) {
	try {
		return createHttpClient({ ...options, fetch: screened(options.fetch) });
	} catch (raw) {
		throw adminErrorOf(raw);
	}
}

/** 리소스 하나: 어떤 작업 이름이든 `call`로 보낸다. */
function resourceOf(call: AdminCall, resource: string): object {
	return new Proxy(Object.create(null), {
		get: (_target, action) =>
			typeof action === "string" && isCallable(action)
				? (input?: unknown) => call({ resource, action }, input)
				: undefined,
	});
}

/** 서버의 HTTP API를 부르는 클라이언트. `baseUrl`에 `?`나 `#`가 있으면 만들 때 `BAD_REQUEST`로 거절한다. */
export function createHttpAdminClient(options: HttpAdminClientOptions = {}): HttpAdminClient {
	const http = connect(options);
	const live = http as unknown as HttpResources;
	const trial = http.dryRun as unknown as HttpResources;

	const call: AdminCall = async ({ resource, action }, input, { signal, dryRun } = {}) => {
		if (!isCallable(resource) || !isCallable(action)) {
			throw new AdminClientError("BAD_REQUEST", "부를 수 없는 리소스나 작업 이름이다");
		}
		if (signal?.aborted) throw abortReasonOf(signal);
		try {
			const out = await (dryRun === true ? trial : live)[resource][action](input, { signal });
			// 신호를 보지 않는 `fetch`는 끊긴 뒤에도 답을 준다. 그만둔 호출이 성공으로 끝나지 않게 한다.
			if (signal?.aborted) throw abortReasonOf(signal);
			return out;
		} catch (raw) {
			throw adminErrorOf(raw, signal);
		}
	};

	const resources = Object.keys(RESOURCES).map((name) => [name, resourceOf(call, name)]);
	return { ...(Object.fromEntries(resources) as AdminClient), call };
}
