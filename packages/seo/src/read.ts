import type { Entry } from "@monti-cms/core";
import { fieldValuesOf, followsOf, safeUrl, withoutEmpty } from "./constants.ts";
import type { SeoImage, SeoMediaLookup, SeoOfOptions, SeoValues } from "./types.ts";

/** 미디어 id의 이미지. 찾지 못했거나 주소가 안전하지 않으면 없다. */
function imageOf(id: string, media: SeoMediaLookup): SeoImage | undefined {
	const image = typeof media === "function" ? media(id) : media.get(id);
	const src = safeUrl(image?.src);
	return image && src !== undefined ? { ...image, src } : undefined;
}

/**
 * 글의 SEO 값을 읽는다. 제목 · 설명 · 이미지는 비어 있으면 `follows` 필드의 값이고, 안전하지 않은 주소는 버린다. `seoFields`에
 * `follows`를 줬으면 여기에도 같은 값을 준다.
 */
export function seoOf(entry: Pick<Entry, "fields">, options: SeoOfOptions = {}): SeoValues {
	const { title = "", imageId, ...values } = fieldValuesOf(entry.fields, followsOf(options));
	const image = imageId !== undefined && options.media ? imageOf(imageId, options.media) : undefined;
	return withoutEmpty({ title, imageId, image, ...values });
}
