import type { Entry } from "../resources/entries/types";

/** 테스트에서 실제로 읽었거나 저장한 작업본을 그대로 발행·취소 요청의 검토 버전으로 옮긴다. */
export function reviewedPublication(entry: Entry) {
	const { id, locale, updated_at, published_at, published_updated_at } = entry;
	if ((published_at === null) !== (published_updated_at === null)) throw new Error("발행본 시각이 일치하지 않는다");
	return {
		id,
		locale,
		expected_updated_at: updated_at.toISOString(),
		expected_published:
			published_at === null || published_updated_at === null
				? null
				: {
						updated_at: published_updated_at.toISOString(),
						published_at: published_at.toISOString(),
					},
	};
}
