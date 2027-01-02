import { MontiError } from "@monti-cms/core";
import type { UploadRejectionDetails } from "@monti-cms/core/rules";

/** 업로드 한 개의 최대 크기(10 MiB). */
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** 브라우저가 그대로 보여 줘도 되는 이미지. 스크립트를 담을 수 있는 SVG는 넣지 않는다. */
const INLINE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

/** 내려받기로만 내주는 파일. HTML처럼 이 사이트의 출처에서 실행될 수 있는 형식은 아예 받지 않는다. */
const DOWNLOAD_TYPES = new Set(["application/pdf", "application/zip", "text/plain", "text/csv"]);

const FILE_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * core가 발급하는 모양(소문자 UUID)의 파일 키인지. 파일 이름이 되는 값은 모두 이 검사를 지나므로 `..`, `/`, NUL 바이트로 저장
 * 폴더를 벗어나는 경로를 만들 수 없다.
 */
export function isFileKey(key: string): boolean {
	return FILE_KEY.test(key);
}

export function assertFileKey(key: string): void {
	if (!isFileKey(key)) throw new MontiError("BAD_REQUEST", "올바른 파일 키가 아니다");
}

export function isAllowedType(mime: string): boolean {
	return INLINE_TYPES.has(mime) || DOWNLOAD_TYPES.has(mime);
}

export function isInlineType(mime: string): boolean {
	return INLINE_TYPES.has(mime);
}

/** 받지 않는 형식이나 크기면 관리자에게 보일 이유와 함께 거절한다. */
export function assertAcceptable({ mime, size }: { mime: string; size: number }): void {
	if (!isAllowedType(mime))
		throw new MontiError("BAD_REQUEST", `받지 않는 파일 형식이다: ${mime || "알 수 없음"}`, {
			reason: "upload_mime_not_allowed",
		} satisfies UploadRejectionDetails);
	if (!Number.isInteger(size) || size < 1 || size > MAX_FILE_SIZE)
		throw new MontiError("BAD_REQUEST", "파일은 1바이트부터 10 MiB까지 올릴 수 있다", {
			reason: "upload_size_out_of_range",
			min_bytes: 1,
			max_bytes: MAX_FILE_SIZE,
		} satisfies UploadRejectionDetails);
}
