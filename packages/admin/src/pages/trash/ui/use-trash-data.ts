import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { listingView } from "../../../entities/folder/model/listing.ts";
import { schemaQueries } from "../../../entities/schema/api/queries.ts";
import { trashQueries } from "../../../entities/trash/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { queryReadState } from "../../../shared/api/query-read-state.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import {
	filterTrashItems,
	sortTrashItems,
	type TrashKindFilter,
	type TrashSortKey,
	type TrashSortOrder,
} from "../model/trash-model.ts";

/** 휴지통 화면의 조회 · 검색 · 종류 필터 · 정렬 · 열 너비 상태. */
export function useTrashData() {
	const client = useAdminClient();
	const [viewPrefs, setViewPrefs] = usePref("trashView");
	const [searchQuery, setSearchQuery] = useState("");
	const [kind, setKind] = useState<TrashKindFilter>("all");
	const [sort, setSort] = useState<TrashSortKey>("trashed_at");
	const [order, setOrder] = useState<TrashSortOrder>("desc");

	const schemaQuery = useQuery(schemaQueries.get(client));
	const listQuery = useQuery(trashQueries.list(client));
	const allItems = listQuery.data ?? [];
	const isFiltered = kind !== "all" || searchQuery.trim().length > 0;

	const visibleItems = useMemo(
		() => sortTrashItems(filterTrashItems(allItems, { kind, search: searchQuery }), sort, order),
		[allItems, kind, order, searchQuery, sort],
	);

	const view = listingView({
		loading: listQuery.isLoading || schemaQuery.isLoading,
		failed: listQuery.isLoadingError,
		correcting: false,
		transitioning: false,
		filtering: isFiltered && allItems.length > 0,
		inFolder: false,
		itemCount: visibleItems.length,
		total: allItems.length,
		childFolderCount: 0,
	});

	const selectSort = useCallback((nextSort: TrashSortKey, nextOrder: TrashSortOrder) => {
		setSort(nextSort);
		setOrder(nextOrder);
	}, []);

	const clearFilters = useCallback(() => {
		setSearchQuery("");
		setKind("all");
	}, []);

	const resizeColumns = useCallback(
		(columnWidths: Record<string, number>) => setViewPrefs({ ...viewPrefs, columnWidths }),
		[setViewPrefs, viewPrefs],
	);

	const resetColumnWidths = useCallback(
		() => setViewPrefs({ ...viewPrefs, columnWidths: undefined }),
		[setViewPrefs, viewPrefs],
	);

	return {
		readState: queryReadState(listQuery),
		schema: schemaQuery.data,
		allItems,
		visibleItems,
		totalCount: allItems.length,
		visibleCount: visibleItems.length,
		hasAnyFolder: allItems.some((item) => item.kind === "folder"),
		view,
		searchQuery,
		kind,
		sort,
		order,
		columnWidths: viewPrefs.columnWidths,
		selectionScope: `${kind}:${searchQuery.trim()}:${sort}:${order}`,
		submitSearch: setSearchQuery,
		selectKind: setKind,
		selectSort,
		clearFilters,
		resizeColumns,
		resetColumnWidths,
		refetch: () => void listQuery.refetch(),
	};
}
