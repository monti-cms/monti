import { compareEntryVersions, isEntryVersion, sameSchemaEpoch } from "@monti-cms/core/entry-version";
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
			return { ...review, id: entry.id, locale: entry.locale, expected_version: entry.version };
		},
		reset: () => {
			epoch += 1;
		},
		changed(before: SessionState, after: SessionState, ownSave: boolean) {
			if (lineageBroken(before, after, ownSave)) epoch += 1;
		},
	};
}

/** 자기 저장은 같은 스키마 세대에서 작업본 버전만 전진시킨다. 첫 생성은 실제 ID와 버전을 한 번만 받을 수 있다. */
export function isOwnSaveResult(from: Entry, result: Entry, created: boolean): boolean {
	if (
		from.locale !== result.locale ||
		from.published_version !== result.published_version ||
		!isEntryVersion(result.version)
	)
		return false;
	if (created) return from.id === "new" && result.id !== "new" && result.published_version === null;
	return (
		from.id === result.id &&
		sameSchemaEpoch(from.version, result.version) &&
		compareEntryVersions(from.version, result.version) < 0
	);
}
