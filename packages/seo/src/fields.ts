import { type FieldSchema, MontiError } from "@monti-cms/core";
import { followsOf, INVALID_LIMITS, limitsOf, SEO_FIELDS } from "./constants.ts";
import type { SeoFieldsOptions, SeoFollows, SeoLimits } from "./types.ts";

const korean = (limits: SeoLimits, follows: SeoFollows) => ({
	title: { label: "SEO 제목", description: `비우면 ${follows.title} 필드를 써요. 권장 ${limits.title}자` },
	description: {
		label: "SEO 설명",
		description: `비우면 ${follows.description} 필드를 써요. 권장 ${limits.description}자`,
	},
	image: { label: "공유 이미지", description: `비우면 ${follows.image} 필드를 써요` },
	canonical: { label: "대표 주소", description: "다른 곳에 먼저 실은 글이면 그 주소" },
	noindex: { label: "검색에서 제외" },
});

const english = (limits: SeoLimits, follows: SeoFollows): ReturnType<typeof korean> => ({
	title: {
		label: "SEO title",
		description: `Uses the ${follows.title} field when empty. Up to ${limits.title} characters`,
	},
	description: {
		label: "SEO description",
		description: `Uses the ${follows.description} field when empty. Up to ${limits.description} characters`,
	},
	image: { label: "Share image", description: `Uses the ${follows.image} field when empty` },
	canonical: { label: "Canonical URL", description: "The original address, if first published elsewhere" },
	noindex: { label: "Hide from search" },
});

const WORDS = { ko: korean, en: english };

/**
 * 컬렉션의 `fields`에 펼쳐 넣는 SEO 필드 다섯. 권장 길이는 설명에만 적고 저장을 막는 `max`로 걸지 않는다. 권장 길이가 1 이상의
 * 정수가 아니면 `BAD_REQUEST`로 거절한다.
 */
export function seoFields(options: SeoFieldsOptions = {}): Record<string, FieldSchema> {
	const limits = limitsOf(options);
	if (limits === null) throw new MontiError("BAD_REQUEST", INVALID_LIMITS);
	const words = WORDS[options.language ?? "ko"](limits, followsOf(options));
	return {
		[SEO_FIELDS.title]: { type: "text", ...words.title },
		[SEO_FIELDS.description]: { type: "text", ...words.description },
		[SEO_FIELDS.image]: { type: "media", ...words.image },
		[SEO_FIELDS.canonical]: { type: "text", ...words.canonical },
		[SEO_FIELDS.noindex]: { type: "boolean", ...words.noindex },
	};
}
