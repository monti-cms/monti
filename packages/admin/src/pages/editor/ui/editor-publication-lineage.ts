import type { Entry } from "../../../data/types.ts";
import {
	matchesPublicationReview,
	type PublicationReview,
	publicationReview,
} from "../../../shared/api/publication-review.ts";
import type { SessionState } from "../model/editor-session.ts";

/** 명시적인 작업본 교체나 다른 편집의 변경을 받아들이면 옛 검토를 잇지 않는다. */
function lineageBroken(before: SessionState, after: SessionState, ownSave: boolean): boolean {
	const external =
		before.entry !== after.entry && !matchesPublicationReview(publicationReview(before.entry), after.entry);
	return (
		(!ownSave && external) ||
		before.docVersion !== after.docVersion ||
		(after.conflict !== null && before.conflict !== after.conflict)
	);
}

/** 검토한 작업본의 버전을 같은 세션의 자기 저장으로만 이어 간다. 확인 창이 들고 있는 검토본만 기억한다. */
export function createPublicationLineage() {
	let epoch = 0;
	const reviewed = new WeakMap<PublicationReview, number>();
	return {
		capture(entry: Entry): PublicationReview {
			const review = publicationReview(entry);
			reviewed.set(review, epoch);
			return review;
		},
		advance(review: PublicationReview, entry: Entry): PublicationReview | null {
			if (reviewed.get(review) !== epoch) return null;
			return { ...review, id: entry.id, locale: entry.locale, expected_updated_at: entry.updated_at };
		},
		reset: () => {
			epoch += 1;
		},
		changed(before: SessionState, after: SessionState, ownSave: boolean) {
			if (lineageBroken(before, after, ownSave)) epoch += 1;
		},
	};
}

/** 자기 저장은 작업본 시각과 새 글의 실제 ID만 바꿀 수 있다. 공개본이나 다른 글의 응답으로 검토를 잇지 않는다. */
export function isOwnSaveResult(from: Entry, result: Entry, created: boolean): boolean {
	const before = publicationReview(from);
	return matchesPublicationReview(
		{ ...before, id: created ? result.id : before.id, expected_updated_at: result.updated_at },
		result,
	);
}
