import { useEffect, useMemo, useRef } from "react";
import { useScopedSelection } from "../../../shared/lib/use-scoped-selection.ts";
import type { useListData } from "./use-list-data.ts";
import type { useListState } from "./use-list-state.ts";

type ListData = ReturnType<typeof useListData>;
type ListState = ReturnType<typeof useListState>;

/** 주소의 폴더가 사라졌으면 최상위로 되돌린다. */
export function useListScopeGuards(data: ListData, state: ListState) {
	const correctRef = useRef(state.correctPlace);
	correctRef.current = state.correctPlace;
	useEffect(() => {
		if (data.folderMissing) correctRef.current({ folder: null });
	}, [data.folderMissing]);
}

/** 글 선택. 조회 조건이 바뀌면 비우고(`ADM-LST-20.1`), 지금 보이는 글만 남기며, 조회를 바꾸는 동안은 비운다. 이어 불러온 글은 저절로 골라지지 않는다. */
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
