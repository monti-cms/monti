import { useMemo } from "react";
import type { Folder } from "../../../data/types.ts";
import { useScopedSelection } from "../../../shared/lib/use-scoped-selection.ts";
import { headerCheckState } from "../model/mixed-selection.ts";

export interface MixedSelectionInput<Item extends { id: string }> {
	/** 바뀌면 선택을 비우는 범위(조회 조건 전체). */
	scope: string;
	/** 지금 체크박스와 함께 보이는 폴더 줄. 폴더 줄에 체크박스가 없는 보기(시트 · 격자)에서는 비워 준다. */
	folders: readonly Folder[];
	/** 지금 불러온 글이나 파일. */
	items: readonly Item[];
	/** 조회를 바꾸는 동안은 아무것도 고르지 않은 것으로 본다. */
	transitioning: boolean;
}

/**
 * 폴더와 항목을 함께 고르는 선택(글 목록 · 미디어 공용). 조회 조건이 바뀌면 비우고, 지금 보이는 것만 남긴다.
 * 이어 불러온 것은 저절로 골라지지 않는다.
 */
export function useMixedSelection<Item extends { id: string }>({
	scope,
	folders,
	items,
	transitioning,
}: MixedSelectionInput<Item>) {
	const rows = useMemo(() => [...folders, ...items], [folders, items]);
	const visibleIds = useMemo(() => rows.map((row) => row.id), [rows]);
	const { selectedIds, setSelectedIds } = useScopedSelection(scope, visibleIds, transitioning);
	const setMany = (ids: readonly string[], checked: boolean) =>
		setSelectedIds((prev) => {
			const next = new Set(prev);
			for (const id of ids) {
				if (checked) next.add(id);
				else next.delete(id);
			}
			return next;
		});
	return {
		selectedIds,
		selected: {
			folders: folders.filter(({ id }) => selectedIds.has(id)),
			items: items.filter(({ id }) => selectedIds.has(id)),
		},
		checkState: headerCheckState(rows, selectedIds),
		clear: () => setSelectedIds(new Set()),
		toggleAll: (checked: boolean) => setSelectedIds(new Set(checked ? visibleIds : [])),
		toggle: (id: string, checked: boolean) => setMany([id], checked),
		deselect: (ids: readonly string[]) => setMany(ids, false),
	};
}
