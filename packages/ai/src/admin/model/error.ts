import { APICallError } from "ai";
import { AiClientError } from "../../client/error.ts";
import { MESSAGES } from "../messages.ts";
import type { Language } from "./types.ts";

/** 실행 요청(SSE)이 HTTP 오류로 거절됐을 때의 상태 코드가 뜻하는 오류 코드. */
const STATUS_CODES: Record<number, string> = {
	400: "BAD_REQUEST",
	401: "UNAUTHORIZED",
	403: "FORBIDDEN",
	404: "NOT_FOUND",
	409: "CONFLICT",
	413: "PAYLOAD_TOO_LARGE",
};

function codeOf(error: unknown): string | undefined {
	if (error instanceof AiClientError) return error.code;
	if (!APICallError.isInstance(error) || error.statusCode === undefined) return undefined;
	return error.statusCode >= 500 ? "INTERNAL_ERROR" : STATUS_CODES[error.statusCode];
}

/** 오류를 미리 정한 안내 문구로 바꾼다. 원문에는 비밀값이나 HTML이 있을 수 있어 화면에 옮기지 않는다. */
export function formatAiError(error: unknown, language: Language): string {
	const phrases: Record<string, string> = MESSAGES[language].errors;
	const code = codeOf(error);
	return code !== undefined && Object.hasOwn(phrases, code) ? phrases[code] : MESSAGES[language].errors.UNKNOWN;
}
