import { isSafeUrl } from "../../../shared/lib/safe-url.ts";

/** 기존 순서를 지키면서 새로 고른 미디어 id를 중복 없이 뒤에 붙인다. */
export function mergeMediaIds(existing: readonly string[], added: readonly string[]): string[] {
	return [...new Set([...existing, ...added])];
}

/** 화면에 그릴 미디어 주소. 미디어의 주소가 위험하면 블록에 직접 적힌 안전한 주소를 쓰고, 둘 다 위험하면 없다. */
export function resolveMediaUrl(
	media: { url?: string | null } | null | undefined,
	directUrl?: unknown,
): string | undefined {
	return [media?.url, directUrl].find((url): url is string => typeof url === "string" && isSafeUrl(url));
}

/** 붙여넣은 HTML의 `<img>` 주소 중 이미지 블록으로 바꿔도 되는 것만 돌려준다. */
export function safePastedImageUrl(raw: string | null | undefined): string | undefined {
	return resolveMediaUrl(null, raw);
}
