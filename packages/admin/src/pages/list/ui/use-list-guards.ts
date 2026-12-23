import { useEffect, useRef } from "react";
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
