import { useEffect, useMemo } from "react";
import type { useListData } from "./use-list-data.ts";
import type { useListState } from "./use-list-state.ts";

type ListData = ReturnType<typeof useListData>;
type ListState = ReturnType<typeof useListState>;

/** 실제 조회 결과와 어긋난 쪽 번호 · 폴더를 유효한 자리로 되돌린다. */
export function useListScopeGuards(data: ListData, state: ListState) {
	// 실제 total 기준으로 현재 페이지가 범위를 벗어나면 URL·조회 상태를 유효한 마지막 쪽으로 보정한다.
	useEffect(() => {
		if (!data.entriesReady || data.pagination.page === state.activePage) return;
		state.setPage(data.pagination.page);
	}, [data.entriesReady, data.pagination.page, state.activePage, state.setPage]);

	// 삭제·이동 등으로 현재 폴더가 사라진 경우 루트로 복귀한다.
	useEffect(() => {
		if (!data.folderMissing) return;
		state.selectFolder(null);
	}, [data.folderMissing, state.selectFolder]);
}

/** 고른 글 가운데 지금 화면에 보이는 것만 남긴다. 조회를 바꾸는 동안은 비운다. */
export function useVisibleSelection(data: ListData, selectedIds: ReadonlySet<string>): Set<string> {
	return useMemo(() => {
		if (selectedIds.size === 0 || data.isTransitioning) return new Set<string>();
		const visible = new Set(data.entries.map((entry) => entry.id));
		return new Set([...selectedIds].filter((id) => visible.has(id)));
	}, [data.entries, data.isTransitioning, selectedIds]);
}
