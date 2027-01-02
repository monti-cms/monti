import type { CoreEntry, Entry, In } from "../../data/types.ts";

/** 편집자가 읽은 언어의 작업본과 발행본 버전. 요청할 때까지 원래 값을 보존한다. */
export type PublicationReview = Pick<
	In<"entries", "unpublish">,
	"id" | "locale" | "expected_version" | "expected_published_version"
>;
/** 선택을 검토한 저장 요청의 시작과 성공 응답을 잇는다. 응답 때 다시 조회하지 않는다. */
export type CaptureOwnSave = (from: Entry) => ((saved: Entry) => void) | undefined;

/** 단건 공개 요청이 시작될 때 골라 둔 행을 성공 응답에서만 선택 해제한다. */
export type CapturePublicationDeselect = (id: string) => () => void;

type ReviewedEntry = Pick<Entry | CoreEntry, "id" | "locale" | "version" | "published_version">;

export function publicationReview(entry: ReviewedEntry): PublicationReview {
	return {
		id: entry.id,
		locale: entry.locale,
		expected_version: entry.version,
		expected_published_version: entry.published_version,
	};
}

/** Core와 동일하게 검토한 두 사본의 토큰을 정확히 비교한다. */
export function matchesPublicationReview(review: PublicationReview, entry: ReviewedEntry): boolean {
	return (
		review.id === entry.id &&
		review.locale === entry.locale &&
		review.expected_version === entry.version &&
		review.expected_published_version === entry.published_version
	);
}
