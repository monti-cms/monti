import type { HttpErrorBody } from "../protocol/types";

/** 비표준 오류 응답일 때 HTTP 상태 코드에 대응하는 기본 오류 코드. */
const STATUS_CODES: Record<number, string> = {
	400: "BAD_REQUEST",
	401: "UNAUTHORIZED",
	403: "FORBIDDEN",
	404: "NOT_FOUND",
	405: "METHOD_NOT_ALLOWED",
	409: "CONFLICT",
	413: "PAYLOAD_TOO_LARGE",
};

/** HTTP 요청 검증 실패나 서버 오류 응답을 나타내는 클라이언트 오류. */
export class HttpClientError extends Error {
	readonly status: number;
	readonly code: string;
	readonly details?: unknown;

	constructor(status: number, code: string, message: string, details?: unknown) {
		super(message);
		this.name = "HttpClientError";
		this.status = status;
		this.code = code;
		this.details = details;
	}
}

/** 요청을 보내기 전에 입력 경계 위반으로 던지는 `400 BAD_REQUEST` 오류. */
export function badRequest(message: string): HttpClientError {
	return new HttpClientError(400, "BAD_REQUEST", message);
}

/** 실패 응답(`!response.ok`)을 `HttpClientError`로 바꾼다. 비표준·HTML 원문은 메시지에 싣지 않는다. */
export async function errorFromResponse(response: Response): Promise<HttpClientError> {
	const parsed = parseJsonError(await response.text());
	if (parsed !== undefined) {
		return new HttpClientError(response.status, parsed.error.code, parsed.error.message, parsed.error.details);
	}
	const code = STATUS_CODES[response.status] ?? "INTERNAL_ERROR";
	return new HttpClientError(response.status, code, `HTTP ${response.status} 오류가 발생했다`);
}

function parseJsonError(text: string): HttpErrorBody | undefined {
	try {
		const value: unknown = JSON.parse(text);
		return isErrorBody(value) ? value : undefined;
	} catch {
		return undefined;
	}
}

function isErrorBody(value: unknown): value is HttpErrorBody {
	if (!isRecord(value) || !isRecord(value.error)) return false;
	return typeof value.error.code === "string" && typeof value.error.message === "string";
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
