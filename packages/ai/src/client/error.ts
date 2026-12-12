/** 상태 코드별 기본 오류 코드. 표준 오류 JSON이 아닌 실패 응답에 사용한다. */
const FALLBACK_CODES: Record<number, string> = {
	400: "BAD_REQUEST",
	401: "UNAUTHORIZED",
	403: "FORBIDDEN",
	404: "NOT_FOUND",
	405: "METHOD_NOT_ALLOWED",
	409: "CONFLICT",
	413: "PAYLOAD_TOO_LARGE",
};

/** `@monti-cms/ai/client` 요청·응답 오류. HTTP 상태, 오류 코드, 메시지, 선택적 상세를 담는다. */
export class AiClientError extends Error {
	readonly status: number;
	readonly code: string;
	readonly details?: unknown;

	constructor(status: number, code: string, message: string, details?: unknown) {
		super(message);
		this.name = "AiClientError";
		this.status = status;
		this.code = code;
		if (details !== undefined) this.details = details;
	}
}

/** 요청 전 입력 검증 실패용 `400 BAD_REQUEST` 오류를 만든다. */
export function badRequest(message: string): AiClientError {
	return new AiClientError(400, "BAD_REQUEST", message);
}

/**
 * 비-`2xx` 응답을 `AiClientError`로 바꾼다. 표준 `{ error: { code, message, details? } }` JSON이면 그대로 옮기고,
 * 비표준·HTML·빈 응답이면 원문과 요청 비밀값을 숨긴 채 상태 코드별 기본 코드로 변환한다.
 */
export async function errorFromResponse(response: Response): Promise<AiClientError> {
	const text = await response.text();
	const parsed = parseJsonOrUndefined(text);
	const standard = standardErrorOf(parsed);
	if (standard !== undefined) {
		return new AiClientError(response.status, standard.code, standard.message, standard.details);
	}
	const code = FALLBACK_CODES[response.status] ?? "INTERNAL_ERROR";
	return new AiClientError(response.status, code, `요청이 실패했습니다 (${response.status})`);
}

function parseJsonOrUndefined(text: string): unknown {
	if (text === "") return undefined;
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

function standardErrorOf(value: unknown): { code: string; message: string; details?: unknown } | undefined {
	if (!isRecord(value) || !isRecord(value.error)) return undefined;
	const { code, message, details } = value.error;
	if (typeof code !== "string" || code === "" || typeof message !== "string") return undefined;
	return { code, message, details };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
