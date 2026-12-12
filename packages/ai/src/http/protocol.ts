import { type ErrorCode, MontiError } from "@monti-cms/core";
import { createUIMessageStreamResponse, type UIMessageChunk } from "ai";
import type { AiHttpCookieOptions, HttpErrorBody, HttpMethod } from "./types";

const JSON_TYPE = "application/json; charset=utf-8";
const NO_STORE = "no-store";
const DEFAULT_BASE_PATH = "/api/ai";
const DEFAULT_COOKIE_NAME = "monti_session";
const MAX_BODY_BYTES = 1_048_576;
const INVALID_COOKIE_NAME = /[\s;=]/;
const FALLBACK_ERROR_BODY = '{"error":{"code":"INTERNAL_ERROR","message":"서버 내부 오류가 발생했습니다"}}';

type MappedCode = ErrorCode | "PAYLOAD_TOO_LARGE";

const ERROR_STATUS: Record<MappedCode, number> = {
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	CONFLICT: 409,
	PAYLOAD_TOO_LARGE: 413,
};

interface KnownError {
	code: MappedCode;
	message: string;
	details?: unknown;
}

/** 본문이 1 MiB를 넘었을 때 던지는 오류. `errorResponse`가 `413`으로 변환한다. */
class PayloadTooLargeError extends Error {
	readonly code = "PAYLOAD_TOO_LARGE";
}

/** ASCII 제어 문자(`\x00`~`\x1f`, `\x7f`) 포함 여부. */
function hasControl(value: string): boolean {
	return [...value].some((char) => {
		const code = char.charCodeAt(0);
		return code <= 0x1f || code === 0x7f;
	});
}

/** 세션 쿠키 이름을 검증해 돌려준다. 빈 문자열·공백·`;`·`=`·제어 문자는 생성 시 거절한다. */
export function resolveCookieName(cookie?: AiHttpCookieOptions): string {
	const name = cookie?.name ?? DEFAULT_COOKIE_NAME;
	if (name === "" || INVALID_COOKIE_NAME.test(name) || hasControl(name)) {
		throw new Error("쿠키 설정이 잘못되었습니다: 올바른 쿠키 이름이 아닙니다");
	}
	return name;
}

/** `Cookie` 헤더에서 이름이 `name`인 첫 쿠키의 값. 값 안의 `=`는 보존한다. */
export function readCookie(header: string | null, name: string): string | undefined {
	const prefix = `${name}=`;
	for (const part of (header ?? "").split(";")) {
		const pair = part.trim();
		if (pair.startsWith(prefix)) return pair.slice(prefix.length);
	}
	return undefined;
}

/** `basePath`를 정규화한다. `?`·`#`가 있으면 생성 시 거절하고, 끝 슬래시를 떼며 `""`·`"/"`는 `""`가 된다. */
export function normalizeBasePath(basePath = DEFAULT_BASE_PATH): string {
	if (basePath.includes("?") || basePath.includes("#")) {
		throw new Error("basePath에는 ?나 #를 포함할 수 없습니다");
	}
	return basePath.replace(/\/+$/, "");
}

/** 요청 본문을 UTF-8 스트림으로 읽되, 수신 바이트가 0이면 `undefined`를, 1 MiB를 넘으면 즉시 스트림을 취소하고 `413`을 던진다. */
export async function readBody(request: Request): Promise<string | undefined> {
	const reader = request.body?.getReader();
	if (reader === undefined) return undefined;
	const decoder = new TextDecoder();
	let text = "";
	let size = 0;
	try {
		for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
			size += chunk.value.byteLength;
			if (size > MAX_BODY_BYTES) {
				void reader.cancel().catch(() => undefined);
				throw new PayloadTooLargeError("요청 본문이 허용 크기(1 MiB)를 넘습니다");
			}
			text += decoder.decode(chunk.value, { stream: true });
		}
		return size === 0 ? undefined : text + decoder.decode();
	} finally {
		reader.releaseLock();
	}
}

/** `200`·`201` JSON 응답. `Cache-Control: no-store`를 항상 붙인다. */
export function jsonResponse(status: 200 | 201, data: unknown): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "content-type": JSON_TYPE, "cache-control": NO_STORE },
	});
}

/** 본문과 `Content-Type`이 없는 `204` 응답. */
export function noContentResponse(): Response {
	return new Response(null, { status: 204, headers: { "cache-control": NO_STORE } });
}

/** AI SDK v7 표준 SSE 응답. `Cache-Control: no-store`를 강제한다. */
export function sseResponse(stream: ReadableStream<UIMessageChunk>): Response {
	return createUIMessageStreamResponse({ stream, headers: { "cache-control": NO_STORE } });
}

/** 허용되지 않은 메서드의 `405` 응답과 `Allow` 헤더. */
export function methodNotAllowedResponse(allow: readonly HttpMethod[]): Response {
	const response = errorJson(405, { code: "METHOD_NOT_ALLOWED", message: "허용되지 않은 메서드입니다" });
	response.headers.set("allow", allow.join(", "));
	return response;
}

/** 도메인·본문 크기 오류는 대응 상태로, 그 밖의 예기치 않은 오류는 원문과 비밀값을 숨긴 `500`으로 변환한다. */
export function errorResponse(error: unknown): Response {
	try {
		if (!isKnownError(error)) {
			return errorJson(500, { code: "INTERNAL_ERROR", message: "서버 내부 오류가 발생했습니다" });
		}
		const { code, message, details } = error;
		return errorJson(ERROR_STATUS[code], { code, message, details });
	} catch {
		return new Response(FALLBACK_ERROR_BODY, {
			status: 500,
			headers: { "content-type": JSON_TYPE, "cache-control": NO_STORE },
		});
	}
}

function errorJson(status: number, error: HttpErrorBody["error"]): Response {
	const body: HttpErrorBody = { error };
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": JSON_TYPE, "cache-control": NO_STORE },
	});
}

function isKnownError(error: unknown): error is KnownError {
	return (
		(error instanceof MontiError && Object.hasOwn(ERROR_STATUS, error.code)) || error instanceof PayloadTooLargeError
	);
}
