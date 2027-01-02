import type { CoreEntry, Entry, In } from "../../data/types.ts";

/** 편집자가 읽은 언어의 작업본과 발행본 상태. 요청할 때까지 원래 값을 보존한다. */
export type PublicationReview = Pick<
	In<"entries", "unpublish">,
	"id" | "locale" | "expected_updated_at" | "expected_published"
>;

type ReviewedEntry = Pick<Entry | CoreEntry, "id" | "locale" | "updated_at" | "published_at" | "published_updated_at">;

const iso = (value: string | Date): string => (typeof value === "string" ? value : value.toISOString());
const sameTime = (left: string, right: string | Date): boolean => Date.parse(left) === Date.parse(iso(right));

export function publicationReview(entry: ReviewedEntry): PublicationReview {
	const { id, locale, updated_at, published_at, published_updated_at } = entry;
	return {
		id,
		locale,
		expected_updated_at: iso(updated_at),
		expected_published:
			published_at !== null && published_updated_at !== null
				? { updated_at: iso(published_updated_at), published_at: iso(published_at) }
				: null,
	};
}

/** Core와 같은 밀리초 정밀도로 검토한 행과 실제 최신 행을 비교한다. */
export function matchesPublicationReview(review: PublicationReview, entry: ReviewedEntry): boolean {
	if (
		review.id !== entry.id ||
		review.locale !== entry.locale ||
		!sameTime(review.expected_updated_at, entry.updated_at)
	)
		return false;
	const expected = review.expected_published;
	if (expected === null) return entry.published_at === null && entry.published_updated_at === null;
	return (
		entry.published_at !== null &&
		entry.published_updated_at !== null &&
		sameTime(expected.updated_at, entry.published_updated_at) &&
		sameTime(expected.published_at, entry.published_at)
	);
}
