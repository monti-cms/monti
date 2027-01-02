import type { Monti } from "@monti-cms/core";

/** 클라이언트가 HTTP 요청을 보낼 때 쓰는 표준 `fetch` 시그니처. */
export type HttpFetch = (input: Parameters<typeof fetch>[0], init?: RequestInit) => Promise<Response>;

/** Node와 브라우저 환경 모두에서 통용되는 요청 헤더 입력 형식. */
type HttpHeaders = NonNullable<RequestInit["headers"]>;

/** `createHttpClient` 옵션. */
export interface HttpClientOptions {
	/** 접두 경로 또는 베이스 URL (기본: `"/api"`). `""`·`"/"`는 루트이며 끝 슬래시는 뗀다. `?`·`#`가 포함되면 생성 시 오류를 던진다. */
	baseUrl?: string;
	/** 사용할 `fetch` 구현 (기본: `globalThis.fetch`). 테스트에서는 `createHttpHandler`를 감싼 메모리 `fetch`를 주입할 수 있다. */
	fetch?: HttpFetch;
	/** 쿠키 전송 정책 (기본: `"same-origin"`). */
	credentials?: RequestInit["credentials"];
	/** 모든 요청에 붙일 기본 헤더(정적 값 또는 동기·비동기 함수). */
	headers?: HttpHeaders | (() => HttpHeaders | Promise<HttpHeaders>);
}

/** 개별 Operation 호출에 넘기는 선택 옵션. */
export interface HttpCallOptions {
	/** 요청 취소 신호. 취소 시 `fetch`의 취소 오류를 그대로 전파한다. */
	signal?: AbortSignal;
	/** 해당 호출에만 덧붙이거나 덮어쓸 헤더(대소문자 무관 병합). */
	headers?: HttpHeaders;
}

/** JSON 직렬화 결과에서 함수 전용 속성을 제거하기 위한 키 판별. */
type NonFunctionKey<T, K extends keyof T> = [Exclude<T[K], undefined>] extends [never]
	? K
	: [Exclude<T[K], undefined>] extends [(...args: never) => unknown]
		? never
		: K;

/**
 * HTTP JSON 응답으로 직렬화된 값의 타입. `Date`·`bigint`는 문자열로 바뀌고, 객체의 함수 속성은 빠진다.
 * (`toJSON`처럼 복잡한 내부 객체나 Zod 스키마가 포함된 `config.get` 반환값도 안전하게 변환되도록 튜플·배열·객체를 재귀 변환한다.)
 */
export type Jsonified<T> = T extends Date | bigint
	? string
	: T extends (...args: never) => unknown
		? never
		: T extends readonly unknown[]
			? { [K in keyof T]: Jsonified<T[K]> }
			: T extends object
				? { [K in keyof T as NonFunctionKey<T, K>]: Jsonified<T[K]> }
				: T;

/** HTTP 클라이언트가 리소스 트리에서 제외하는 엔진 전용 메서드. */
type EngineMethodKey = "spec" | "transaction" | "dryRun" | "onEvent" | "flushEvents" | "withStoredKey";

/** 한 Operation의 HTTP 호출 시그니처. 선택적 두 번째 인자로 `HttpCallOptions`를 받는다. */
type HttpCall<I, O, Optional extends boolean> = Optional extends true
	? (input?: I, options?: HttpCallOptions) => Promise<Jsonified<O>>
	: (input: I, options?: HttpCallOptions) => Promise<Jsonified<O>>;

/**
 * 서버 쿠키·REST·JSON 규약에 맞춘 코어 6개 호출의 HTTP 타입 보정.
 * - `session.get`·`session.delete`: 쿠키로만 토큰을 보내므로 `token` 입력을 막고 빈 입력만 선택으로 받는다.
 * - `session.create`: 토큰 원문 대신 `{ ok: true }`를 반환한다.
 * - `admin.create`: 토큰 원문을 뺀 계정 정보만 반환한다.
 * - `entries.get`: HTTP 경로 규칙에 따라 `:id` 분기만 허용한다.
 * - `config.get`: 응답에 실리지 않는 `preview`를 뺀다.
 */
type OperationOverride<R, A, I, O, Optional extends boolean> = [R, A] extends ["session", "get" | "delete"]
	? HttpCall<Record<string, never>, O, true>
	: [R, A] extends ["session", "create"]
		? HttpCall<I, { ok: true }, Optional>
		: [R, A] extends ["admin", "create"]
			? HttpCall<I, Omit<O, "token">, Optional>
			: [R, A] extends ["entries", "get"]
				? HttpCall<[Extract<I, { id: string }>] extends [never] ? I : Extract<I, { id: string }>, O, Optional>
				: [R, A] extends ["config", "get"]
					? HttpCall<I, Omit<O, "preview">, Optional>
					: HttpCall<I, O, Optional>;

/** Operation 함수 하나를 HTTP 호출 시그니처로 바꾼다. */
type HttpOperation<R, A, Fn> = Fn extends (...args: infer Args) => Promise<infer O>
	? OperationOverride<R, A, Exclude<Args[0], undefined>, O, [] extends Args ? true : false>
	: never;

/** 한 리소스 안의 모든 Operation을 HTTP 호출로 바꾼다. */
type HttpResource<R, T> = {
	[A in keyof T]: HttpOperation<R, A, T[A]>;
};

/** 엔진 메서드를 뺀 리소스 트리의 HTTP 클라이언트 형태. */
type HttpResources<M> = {
	[R in Exclude<keyof M, EngineMethodKey>]: HttpResource<R, M[R]>;
};

/** 코어 HTTP 조회 가운데 입력에 문자열 `id`가 반드시 필요한 리소스 이름들. */
type CoreHttpResources = HttpResources<Monti>;
export type CoreIdGetResource = {
	[R in keyof CoreHttpResources]: CoreHttpResources[R] extends { get: (input: infer I, ...args: never[]) => unknown }
		? [I] extends [{ id: string }]
			? R
			: never
		: never;
}[keyof CoreHttpResources];

/** `M["dryRun"]` 콜백이 받는 쓰기 전용 클라이언트 타입을 추출한다. */
type DryRunTarget<M> = M extends {
	dryRun<T>(fn: (tx: infer W, ...args: unknown[]) => Promise<T>): Promise<T>;
}
	? W
	: never;

/** 코어 리소스 부분: `M["dryRun"]`의 쓰기 전용 클라이언트에 HTTP 규칙을 적용한 형태. */
type CoreDryRunResources<M> = [DryRunTarget<M>] extends [never] ? unknown : HttpResources<DryRunTarget<M>>;

/** 읽기 표준 동사. 시험 실행 대상에서 뺀다. */
type ReadAction = "list" | "get";

/** 리소스 `R`에서 기본 `Monti`에 없고 읽기 동사(`list`·`get`)도 아닌 플러그인 액션 키. */
type ExtraPluginAction<M, R extends keyof M> = R extends keyof Monti
	? Exclude<keyof M[R], keyof Monti[R] | ReadAction>
	: Exclude<keyof M[R], ReadAction>;

/** 플러그인 리소스(새 리소스와 기존 코어 리소스 확장 포함)에서 읽기 동사를 뺀 작업을 HTTP 호출로 바꾼다. */
type PluginDryRunResources<M> = {
	[R in Exclude<keyof M, EngineMethodKey> as [ExtraPluginAction<M, R>] extends [never] ? never : R]: HttpResource<
		R,
		Pick<M[R], ExtraPluginAction<M, R>>
	>;
};

/** `client.dryRun`의 타입: 코어 쓰기 전용 클라이언트에 플러그인 리소스의 쓰기 작업을 더한 형태. */
export type HttpDryRunClient<M extends object = Monti> = CoreDryRunResources<M> & PluginDryRunResources<M>;

/** `@monti-cms/http/client`가 돌려주는 타입 안전 HTTP 클라이언트. 플러그인은 `Monti & { ... }`로 확장한다. */
export type HttpClient<M extends object = Monti> = HttpResources<M> & {
	readonly dryRun: HttpDryRunClient<M>;
};

/** 내부 요청 대상: 리소스 이름, 액션 이름, 시험 실행 여부. */
export interface RequestTarget {
	resource: string;
	action: string;
	dryRun: boolean;
}

/** `fetch`에 넘길 준비가 끝난 요청 정보. */
export interface BuiltRequest {
	url: string;
	method: string;
	body?: string;
}
