import { safeUrl } from "../../constants.ts";

/** 공유 카드에 그릴 이미지의 주소. 이미지가 아니거나 주소가 안전하지 않으면 `undefined`다. */
export function shareImageOf(media: { mime_type: string; url: string } | undefined): string | undefined {
	return media?.mime_type.startsWith("image/") ? safeUrl(media.url) : undefined;
}
