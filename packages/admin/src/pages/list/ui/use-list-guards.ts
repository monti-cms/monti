import { useEffect, useMemo } from "react";
import type { useListData } from "./use-list-data.ts";
import type { useListState } from "./use-list-state.ts";

type ListData = ReturnType<typeof useListData>;
type ListState = ReturnType<typeof useListState>;

/** 실제 조회 결과와 어긋난 쪽 번호 · 폴더를 유효한 자리 하나로 되돌린다. 사라진 폴더면 루트 1쪽, 아니면 마지막 쪽으로 줄인다. */
export function useListScopeGuards(data: ListData, state: ListState) {
	const { correctPlace, activeFolder, activePage } = state;
	useEffect(() => {
		if (data.folderMissing) correctPlace({ folder: undefined, page: 1 });
		else if (data.entriesReady && data.pagination.page !== activePage)
			correctPlace({ folder: activeFolder, page: data.pagination.page });
	}, [activeFolder, activePage, correctPlace, data.entriesReady, data.folderMissing, data.pagination.page]);
}

/** 고른 글 가운데 지금 화면에 보이는 것만 남긴다. 조회를 바꾸는 동안은 비운다. */
export function useVisibleSelection(data: ListData, selectedIds: ReadonlySet<string>): Set<string> {
	return useMemo(() => {
		if (selectedIds.size === 0 || data.isTransitioning) return new Set<string>();
		const visible = new Set(data.entries.map((entry) => entry.id));
		return new Set([...selectedIds].filter((id) => visible.has(id)));
	}, [data.entries, data.isTransitioning, selectedIds]);
}
