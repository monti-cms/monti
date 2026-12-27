import { createHttpClient, HttpClientError, type HttpClientOptions } from "@monti-cms/http/client";
import { type AdminCall, abortReasonOf, isAbortError, isAdminErrorCode } from "./call.ts";
import { type AdminClient, AdminClientError } from "./client.ts";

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

/** HTTP 클라이언트의 Proxy가 작업으로 보지 않는 속성. Promise · 직렬화 · 문자열 변환이 찾는다. */
const RESERVED_NAMES = new Set(["then", "toJSON", "toString", "valueOf"]);

/** 주소의 한 칸이 되지 못하는 이름. `.`과 `..`은 다른 경로로 풀린다. */
const PATH_NAMES = new Set(["", ".", ".."]);

function isCallable(name: string): boolean {
	return !PATH_NAMES.has(name) && !RESERVED_NAMES.has(name);
}

/** 화면이 받을 오류. 허용한 코드의 서버 오류만 내용을 옮기고, 나머지는 원문에 비밀값이 섞일 수 있어 고정 문구만 남긴다. */
function adminErrorOf(raw: unknown, signal?: AbortSignal): unknown {
	if (signal?.aborted) return abortReasonOf(signal);
	if (isAbortError(raw, signal)) return raw;
	if (raw instanceof HttpClientError && isAdminErrorCode(raw.code)) {
		return new AdminClientError(raw.code, raw.message, raw.details);
	}
	return new AdminClientError("INTERNAL_ERROR", "요청을 처리하지 못했어요");
}

function connect(options: HttpAdminClientOptions) {
	try {
		return createHttpClient(options);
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
		if (!isCallable(resource) || !isCallable(action) || resource === "dryRun") {
			throw new AdminClientError("BAD_REQUEST", "부를 수 없는 리소스나 작업 이름이다");
		}
		if (signal?.aborted) throw abortReasonOf(signal);
		try {
			return await (dryRun === true ? trial : live)[resource][action](input, { signal });
		} catch (raw) {
			throw adminErrorOf(raw, signal);
		}
	};

	const resources = Object.keys(RESOURCES).map((name) => [name, resourceOf(call, name)]);
	return { ...(Object.fromEntries(resources) as AdminClient), call };
}
