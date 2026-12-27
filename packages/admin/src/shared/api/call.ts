import { type AdminClient, AdminClientError, type AdminErrorCode } from "./client.ts";

// 메모리 어댑터와 HTTP 어댑터가 공유하는 단일 호출 계약(`AdminCall`), 오류 정규화, 보호 호출 `UNAUTHORIZED` 감지.

/** 호출 대상: 리소스 이름과 액션 이름. */
export interface AdminCallTarget {
	resource: string;
	action: string;
}

/** 개별 호출에 넘기는 선택 옵션. */
export interface AdminCallOptions {
	/** 요청 취소 신호. 취소 시 `AdminClientError`로 감싸지 않고 원래 취소 오류를 전파한다. */
	signal?: AbortSignal;
	/** `true`면 쓰기 작업을 저장소에 반영하지 않고 시험 실행한다. 읽기·외부 효과 작업에는 거절한다. */
	dryRun?: boolean;
}

/** 모든 어댑터(메모리 · HTTP)가 구현하는 단일 비동기 호출 함수. */
export type AdminCall = (target: AdminCallTarget, input?: unknown, options?: AdminCallOptions) => Promise<unknown>;

/** 어댑터 오류에서 그대로 유지하는 `AdminClientError` 코드 집합. */
const ADMIN_ERROR_CODES = new Set<AdminErrorCode>([
	"BAD_REQUEST",
	"UNAUTHORIZED",
	"FORBIDDEN",
	"NOT_FOUND",
	"CONFLICT",
	"INTERNAL_ERROR",
]);

export function isAbortError(error: unknown, signal?: AbortSignal): boolean {
	if (signal?.aborted && Object.is(error, signal.reason)) return true;
	if (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError") return true;
	return error instanceof Error && error.name === "AbortError";
}

/** 끊긴 신호의 사유. `abort(null)`의 `null`도 사유이므로 그대로 돌려주고, 사유가 없을 때만 `AbortError`를 만든다. */
export function abortReasonOf(signal: AbortSignal): unknown {
	return signal.reason !== undefined ? signal.reason : new DOMException("요청이 취소됐다", "AbortError");
}

export function isAdminErrorCode(code: unknown): code is AdminErrorCode {
	return typeof code === "string" && ADMIN_ERROR_CODES.has(code as AdminErrorCode);
}

/**
 * 어댑터가 던진 오류를 `AdminClientError`로 정규화한다.
 * - 취소 오류(`AbortError` 또는 `signal.reason`)는 감싸지 않고 같은 객체 그대로 돌려준다.
 * - `AdminErrorCode`를 가진 `AdminClientError`나 일반 오류 객체는 그 코드를 유지한다.
 * - 그 밖의 코드나 코드가 없는 오류는 `INTERNAL_ERROR` `AdminClientError`로 바꾼다.
 */
export function normalizeAdminError(error: unknown, signal?: AbortSignal): unknown {
	if (isAbortError(error, signal)) return error;
	if (error instanceof AdminClientError && isAdminErrorCode(error.code)) return error;
	const candidate = error !== null && typeof error === "object" ? (error as Record<string, unknown>) : null;
	const message =
		candidate !== null && typeof candidate.message === "string" && candidate.message.length > 0
			? candidate.message
			: error instanceof Error && error.message.length > 0
				? error.message
				: "요청을 처리하지 못했어요";
	if (candidate !== null && isAdminErrorCode(candidate.code)) {
		return new AdminClientError(candidate.code, message, candidate.details);
	}
	return new AdminClientError("INTERNAL_ERROR", message);
}

/** `AdminCall`에 오류 정규화와 보호 호출(`session` 제외)의 `UNAUTHORIZED` 감지를 한 번에 감싼다. */
export function observeAdminCall(call: AdminCall, onUnauthorized?: () => void): AdminCall {
	return async (target, input, options) => {
		const signal = options?.signal;
		try {
			return await call(target, input, options);
		} catch (raw) {
			if (isAbortError(raw, signal)) throw raw;
			const error = normalizeAdminError(raw, signal);
			if (target.resource !== "session" && error instanceof AdminClientError && error.code === "UNAUTHORIZED") {
				onUnauthorized?.();
			}
			throw error;
		}
	};
}

/** `AdminCall`을 노출하는 클라이언트(`MemoryClient` 등)에서 내부 `AdminCall`을 꺼내거나 메서드 호출로 감싼다. */
export function adminCallOf(client: AdminClient): AdminCall {
	const direct = (client as { call?: unknown }).call;
	if (typeof direct === "function") return direct as AdminCall;
	return async ({ resource, action }, input, options) => {
		if (options?.dryRun === true) {
			throw new AdminClientError("BAD_REQUEST", "이 클라이언트는 시험 실행(dryRun)을 지원하지 않는다");
		}
		if (options?.signal?.aborted) throw abortReasonOf(options.signal);
		if (!Object.hasOwn(client, resource)) {
			throw new AdminClientError("NOT_FOUND", `알 수 없는 리소스다: ${resource}`);
		}
		const group = (client as unknown as Record<string, unknown>)[resource];
		if (group === null || typeof group !== "object" || !Object.hasOwn(group, action)) {
			throw new AdminClientError("NOT_FOUND", `알 수 없는 작업이다: ${resource}.${action}`);
		}
		const fn = (group as Record<string, unknown>)[action];
		if (typeof fn !== "function") {
			throw new AdminClientError("NOT_FOUND", `알 수 없는 작업이다: ${resource}.${action}`);
		}
		const args = input === undefined ? [] : [input];
		return (fn as (...a: unknown[]) => Promise<unknown>).apply(group, args);
	};
}
