import { useRef, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { type MixedSelectionInput, useMixedSelection } from "../../../entities/folder/ui/use-mixed-selection.ts";
import {
	type CaptureOwnSave,
	matchesPublicationReview,
	type PublicationReview,
	publicationReview,
} from "../../../shared/api/publication-review.ts";
import { useLatestActions } from "../../../shared/lib/use-latest-actions.ts";
import { publishableIds, unpublishableIds } from "../model/rows.ts";

interface ReviewedRow {
	entry: Entry;
	review: PublicationReview;
}

interface Reviews {
	scope: string;
	rows: ReadonlyMap<string, ReviewedRow>;
	/** 고르기 시작한 때의 행. Shift로 함께 고른 행도 이 시점으로 검토한다. */
	offered: readonly ReviewedRow[] | null;
}

const emptyReviews = (scope: string): Reviews => ({ scope, rows: new Map(), offered: null });

/** 검토 시점을 바꾸지 않으면서 이번 선택에 새로 들어온 행만 추가한다. */
function acceptSelection(state: Reviews, selectedIds: ReadonlySet<string>): Reviews {
	const rows = new Map([...state.rows].filter(([id]) => selectedIds.has(id)));
	for (const row of state.offered ?? []) {
		if (selectedIds.has(row.entry.id) && !rows.has(row.entry.id)) rows.set(row.entry.id, row);
	}
	return { ...state, rows, offered: null };
}

/** 기존 폴더·글 선택을 사용하되 발행/취소만 고른 순간의 언어·두 버전으로 실행한다. */
export function useReviewedSelection(input: MixedSelectionInput<Entry>, locale: string) {
	const selection = useMixedSelection(input);
	const [state, setState] = useState(() => emptyReviews(input.scope));
	let current = state;
	if (state.scope !== input.scope) {
		current = emptyReviews(input.scope);
		setState(current);
	} else if (state.offered !== null) {
		current = acceptSelection(state, selection.selectedIds);
		setState(current);
	}

	const latest = useRef(current);
	latest.current = current;
	const deselect = (ids: readonly string[]) => {
		setState((before) => ({ ...before, rows: new Map([...before.rows].filter(([id]) => !ids.includes(id))) }));
		selection.deselect(ids);
	};

	const actions = useLatestActions({
		toggle: (id: string, checked: boolean, shiftKey = false) => {
			if (input.transitioning) return;
			setState((before) => ({
				...before,
				offered: input.items
					.filter((entry) => entry.locale === locale)
					.map((entry) => ({ entry, review: publicationReview(entry) })),
			}));
			selection.toggle(id, checked, shiftKey);
		},
		clear: () => {
			setState(emptyReviews(input.scope));
			selection.clear();
		},
		deselect,
		/** 저장을 시작한 때 선택 검토본이 같은 작업본이면 성공한 내 저장을 이어 받을 수 있다. */
		captureOwnSave: ((from) => {
			const row = current.rows.get(from.id);
			if (!row || !matchesPublicationReview(row.review, from)) return;
			return (saved) => {
				setState((before) => {
					// 고른 시점부터 직접 이어진 저장만 받는다. 재선택이나 다른 조회 범위는 이미 다른 검토본이다.
					if (before.scope !== current.scope || before.rows.get(from.id) !== row) return before;
					const review = publicationReview(saved);
					return { ...before, rows: new Map(before.rows).set(from.id, { entry: saved, review }) };
				});
			};
		}) satisfies CaptureOwnSave,
		/** 요청을 시작할 때 골랐던 행만 끝날 때 해제한다. 다시 고른 행이나 다른 조회 범위의 선택은 건드리지 않는다. */
		captureDeselect: (id: string) => {
			const row = current.rows.get(id);
			return () => {
				if (row && latest.current.scope === current.scope && latest.current.rows.get(id) === row) deselect([id]);
			};
		},
	});
	const reviews = [...current.rows.values()].filter(({ review }) => review.locale === locale);
	const rows = reviews.map(({ entry }) => entry);
	const publishIds = publishableIds(rows, selection.selectedIds, locale);
	const unpublishIds = unpublishableIds(rows, selection.selectedIds, locale);
	return {
		...selection,
		...actions,
		publishReviews: reviews.filter(({ entry }) => publishIds.includes(entry.id)).map(({ review }) => review),
		unpublishReviews: reviews.filter(({ entry }) => unpublishIds.includes(entry.id)).map(({ review }) => review),
	};
}
