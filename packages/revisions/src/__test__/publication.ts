import type { Monti } from "@monti-cms/core";

/** 테스트의 발행·취소마다 그 시점에 읽은 해당 언어 작업본 버전을 전달한다. */
export async function reviewedPublication(monti: Monti, id: string, locale: string) {
	const draft = await monti.entries.get({ id, locale, draft: true });
	return {
		id,
		locale,
		expected_updated_at: draft.updated_at.toISOString(),
		expected_published:
			draft.published_at === null || draft.published_updated_at === null
				? null
				: { updated_at: draft.published_updated_at.toISOString(), published_at: draft.published_at.toISOString() },
	};
}
