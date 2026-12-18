import { useEffect, useMemo, useRef } from "react";
import { useScopedSelection } from "../../../shared/lib/use-scoped-selection.ts";
import type { useListData } from "./use-list-data.ts";
import type { useListState } from "./use-list-state.ts";

type ListData = ReturnType<typeof useListData>;
type ListState = ReturnType<typeof useListState>;

/** 실제 조회 결과와 어긋난 쪽 번호 · 폴더를 유효한 자리 하나로 되돌린다. 사라진 폴더면 루트 1쪽, 아니면 마지막 쪽으로 줄인다. */
export function useListScopeGuards(data: ListData, state: ListState) {
	const correctRef = useRef(state.correctPlace);
	correctRef.current = state.correctPlace;
	const { activePage } = state;
	useEffect(() => {
		if (data.folderMissing) correctRef.current({ folder: null });
		else if (data.entriesReady && data.pagination.page !== activePage)
			correctRef.current({ page: data.pagination.page });
	}, [activePage, data.entriesReady, data.folderMissing, data.pagination.page]);
}

/** 글 선택. 조회 입력이 바뀌면 비우고(`ADM-LST-20.1`), 지금 보이는 글만 남기며, 조회를 바꾸는 동안은 비운다. */
export function useListSelection(data: ListData) {
	const visibleIds = useMemo(() => data.entries.map((entry) => entry.id), [data.entries]);
	const { selectedIds, setSelectedIds } = useScopedSelection(data.selectionScope, visibleIds, data.isTransitioning);
	return {
		selectedIds,
		clear: () => setSelectedIds(new Set()),
		toggleAll: (checked: boolean) => setSelectedIds(checked ? new Set(visibleIds) : new Set()),
		toggle: (id: string, checked: boolean) =>
			setSelectedIds((prev) => {
				const next = new Set(prev);
				if (checked) next.add(id);
				else next.delete(id);
				return next;
			}),
	};
}
