import { createHash } from "node:crypto";
import { MontiError } from "@monti-cms/core";

/** PostgreSQL `integer` 최대값: `maxBytes`·`maxMediaBytes` 상한. */
export const MAX_BYTES_LIMIT = 2_147_483_647;

/** `jsonFormat` 메타데이터 JSON 파일 1건의 기본 최대 읽기 크기(50 MiB). */
export const DEFAULT_JSON_MAX_BYTES = 50 * 1024 * 1024;

/** 미디어 확장자로 허용하는 ASCII 패턴: 마침표 + 영숫자 1~10자. */
const SAFE_EXTENSION = /^\.[a-z0-9]{1,10}$/i;

/** 그대로 파일 이름으로 쓸 수 있는 컬렉션 패턴(`__` 접두사 제외). */
const PLAIN_COLLECTION = /^(?!__)[a-z0-9_-]+$/;

/**
 * `/` 구분 정규 상대 경로인지 검증한다. 빈 문자열, 선행·후행 `/`, 연속 `//`, `.`·`..` 세그먼트,
 * 역슬래시 `\`, NUL 바이트 `\0`이 들어 있으면 `BAD_REQUEST`로 거절한다.
 */
export function normalizePath(relPath: string): string {
	if (relPath === "" || relPath.startsWith("/") || relPath.endsWith("/")) {
		throw new MontiError("BAD_REQUEST", `올바르지 않은 상대 경로다: "${relPath}"`);
	}
	if (relPath.includes("\\") || relPath.includes("\u0000")) {
		throw new MontiError("BAD_REQUEST", `경로에 허용되지 않은 문자가 들어 있다: "${relPath}"`);
	}
	const segments = relPath.split("/");
	if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
		throw new MontiError("BAD_REQUEST", `경로에 허용되지 않은 세그먼트가 들어 있다: "${relPath}"`);
	}
	return relPath;
}

/** 바이트 상한 옵션이 `1..MAX_BYTES_LIMIT` 정수인지 검증한다. */
export function assertMaxBytes(maxBytes: number): number {
	if (!Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_BYTES_LIMIT) {
		throw new MontiError("BAD_REQUEST", `바이트 상한은 1 이상 ${MAX_BYTES_LIMIT} 이하 정수여야 한다`);
	}
	return maxBytes;
}

/** 원본 파일 이름에서 경로 이동을 제거하고 안전한 ASCII 확장자만 붙인 번들 미디어 경로(`media/<id>[.<ext>]`). */
export function safeMediaPath(id: string, filename: string): string {
	const base = filename.split(/[\\/]/).pop() ?? "";
	const dot = base.lastIndexOf(".");
	const ext = dot > 0 ? base.slice(dot) : "";
	const safeExt = SAFE_EXTENSION.test(ext) ? ext.toLowerCase() : "";
	return `media/${id.toLowerCase()}${safeExt}`;
}

/** 컬렉션 이름을 충돌 없는 `entries/*.json` 경로로 바꾼다. 특수 문자·대문자·`__` 접두사는 `entries/__<sha256-32>.json`으로 격리한다. */
export function encodeCollectionFile(collection: string): string {
	if (PLAIN_COLLECTION.test(collection)) return `entries/${collection}.json`;
	const hash = createHash("sha256").update(collection).digest("hex").slice(0, 32);
	return `entries/__${hash}.json`;
}
