import type { Core, ErrorCode, Jsonified } from "../../data/types.ts";

// 화면이 데이터를 받는 비동기 계약. 실제 서버는 HTTP 어댑터(`http-client.ts`)가, 데모와 스토리는
// 메모리 픽스처 어댑터(`memory-client.ts`)가 채운다. 모양은 core의 `Monti`에서 뽑고 HTTP JSON·쿠키 규약에 맞춘다.

/** 화면이 부르는 리소스. 관리자 계정 만들기(`admin`)는 설치 때만 쓰므로 뺀다. */
type ClientResource = Exclude<keyof Core, "admin">;

/** HTTP 쿠키·REST 규약에 맞춘 호출 시그니처(응답은 `Jsonified`, `session.get`/`delete`는 무인자, `session.create`는 `{ ok: true }`, `entries.get`은 `id` 분기, `config.get`은 `preview` 없음). */
type ClientCall<R, A, F> = F extends (...args: infer P) => Promise<infer O>
	? [R, A] extends ["session", "get" | "delete"]
		? () => Promise<Jsonified<O>>
		: [R, A] extends ["session", "create"]
			? (...args: P) => Promise<{ ok: true }>
			: [R, A] extends ["entries", "get"]
				? (input: Extract<P[0], { id: string }>) => Promise<Jsonified<O>>
				: [R, A] extends ["config", "get"]
					? (...args: P) => Promise<Jsonified<Omit<O, "preview">>>
					: (...args: P) => Promise<Jsonified<O>>
	: never;

/** 화면이 쓰는 비동기 클라이언트: 리소스마다 core와 같은 이름의 작업. */
export type AdminClient = { [R in ClientResource]: { [A in keyof Core[R]]: ClientCall<R, A, Core[R][A]> } };

/** 작업 하나의 이름(`"entries.update"`). 오류를 일부러 낼 작업을 고를 때 쓴다. */
export type AdminOperationKey = { [R in ClientResource]: `${R}.${keyof Core[R] & string}` }[ClientResource];

/** 클라이언트 오류의 코드: core의 코드와, 서버 HTTP 입구가 내는 내부 오류(`INTERNAL_ERROR`). */
export type AdminErrorCode = ErrorCode | "INTERNAL_ERROR";

/** 작업이 실패했을 때 던지는 오류. 화면은 `code`로 말을 고른다(`errorMessage`). */
export class AdminClientError extends Error {
	readonly code: AdminErrorCode;
	readonly details?: unknown;

	constructor(code: AdminErrorCode, message: string, details?: unknown) {
		super(message);
		this.name = "AdminClientError";
		this.code = code;
		this.details = details;
	}
}

// 실제 전송이 거절된 경우만 표시한다. 원래 오류나 전송 주소를 오류 객체에 붙이지 않는다.
const transportFailures = new WeakSet<AdminClientError>();

export function transportFailure(): AdminClientError {
	const error = new AdminClientError("INTERNAL_ERROR", "요청을 처리하지 못했어요");
	transportFailures.add(error);
	return error;
}

export function isTransportFailure(error: unknown): error is AdminClientError {
	return error instanceof AdminClientError && transportFailures.has(error);
}
