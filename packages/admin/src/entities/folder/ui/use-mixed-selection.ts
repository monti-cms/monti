import { useMemo, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { useLatestActions } from "../../../shared/lib/use-latest-actions.ts";
import { type RangeSelection, selectRange } from "../model/mixed-selection.ts";

export interface MixedSelectionInput<Item extends { id: string }> {
	/** 바뀌면 선택을 비우는 범위(조회 조건 전체). */
	scope: string;
	/** 지금 보이는 폴더. 어느 보기에서든 항목보다 먼저 선다. */
	folders: readonly Folder[];
	/** 지금 불러온 글이나 파일. */
	items: readonly Item[];
	/** 조회를 바꾸는 동안은 아무것도 고르지 않은 것으로 보고, 눌러도 바뀌지 않는다. */
	transitioning: boolean;
}

const NONE: RangeSelection = { selectedIds: new Set(), anchorId: null };

/**
 * 폴더와 항목을 함께 고르는 선택(글 목록 · 미디어 공용). 조회 조건이 바뀌면 그리는 도중에 비우고, 지금 보이는 것만 남긴다.
 * 이어 불러온 것은 저절로 골라지지 않는다. `toggle` · `clear` · `deselect`의 정체는 바뀌지 않는다.
 */
export function useMixedSelection<Item extends { id: string }>({
	scope,
	folders,
	items,
	transitioning,
}: MixedSelectionInput<Item>) {
	const [picked, setPicked] = useState(NONE);
	const [prevScope, setPrevScope] = useState(scope);
	if (prevScope !== scope) {
		setPrevScope(scope);
		setPicked(NONE);
	}
	const visibleIds = useMemo(() => [...folders, ...items].map(({ id }) => id), [folders, items]);
	const selectedIds = useMemo<ReadonlySet<string>>(() => {
		if (transitioning || picked.selectedIds.size === 0) return NONE.selectedIds;
		return new Set(visibleIds.filter((id) => picked.selectedIds.has(id)));
	}, [picked, visibleIds, transitioning]);
	const actions = useLatestActions({
		/** `shiftKey`면 마지막으로 누른 것부터 `id`까지 한꺼번에 `checked`로 맞춘다. */
		toggle: (id: string, checked: boolean, shiftKey = false) => {
			if (transitioning) return;
			setPicked((prev) => selectRange(visibleIds, prev.selectedIds, prev.anchorId, id, checked, shiftKey));
		},
		clear: () => setPicked(NONE),
		deselect: (ids: readonly string[]) =>
			setPicked((prev) => ({
				...prev,
				selectedIds: new Set([...prev.selectedIds].filter((id) => !ids.includes(id))),
			})),
	});
	return {
		...actions,
		selectedIds,
		selected: {
			folders: folders.filter(({ id }) => selectedIds.has(id)),
			items: items.filter(({ id }) => selectedIds.has(id)),
		},
	};
}
