import type { Core, ErrorCode } from "../../data/types.ts";

// 화면이 데이터를 받는 비동기 계약. 지금은 메모리 픽스처 어댑터(`memory-client.ts`)가 채우고, 서버가 오면
// `@monti-cms/http/client`가 같은 자리에 끼운다. 모양은 core의 `Monti`에서 뽑으므로 손으로 옮겨 적은 타입이 없다.

/** 화면이 부르는 리소스. 관리자 계정 만들기(`admin`)는 설치 때만 쓰므로 뺀다. */
type ClientResource = Exclude<keyof Core, "admin">;

/** core 작업 하나를 같은 입력 · 결과의 비동기 호출로. 생략할 수 있는 입력은 그대로 생략할 수 있다. */
type Call<F> = F extends (...args: infer P) => Promise<infer O> ? (...args: P) => Promise<O> : never;

/** 화면이 쓰는 비동기 클라이언트: 리소스마다 core와 같은 이름의 작업. */
export type AdminClient = { [R in ClientResource]: { [A in keyof Core[R]]: Call<Core[R][A]> } };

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
