import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MediaDetail, MediaListInput } from "../../../data/types.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { childFolders } from "../../../entities/folder/model/shelf.ts";
import { folderPath } from "../../../entities/folder/model/tree.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import {
	buildMediaListInput,
	clampMediaPage,
	type MediaKind,
	type MediaOrder,
	type MediaPageSize,
	type MediaSort,
} from "../../../entities/media/model/media-file.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import type { SearchChangeOptions } from "../../../shared/lib/search-change.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import type { MediaViewMode } from "../model/media-model.ts";

export interface MediaSearchState {
	folder?: string;
	file?: string;
}

export interface UseMediaDataInput {
	folder?: string;
	file?: string;
	onSearchChange: (next: MediaSearchState, options?: SearchChangeOptions) => void;
	onResetSelection: () => void;
}

/** 미디어 목록 · 폴더 · 상세 조회, 필터·정렬·페이지 상태, 주소 복구 훅. */
export function useMediaData({ folder, file, onSearchChange, onResetSelection }: UseMediaDataInput) {
	const client = useAdminClient();
	const [viewPrefs, setViewPrefs] = usePref("mediaView");
	const [searchQuery, setSearchQuery] = useState("");
	const [kind, setKind] = useState<MediaKind | "all">("all");
	const [sort, setSort] = useState<MediaSort>("created_at");
	const [order, setOrder] = useState<MediaOrder>("desc");
	const [page, setPage] = useState(1);

	const currentFolderId = folder ?? null;
	const foldersQuery = useQuery(folderQueries.list(client, "media"));
	const folders = foldersQuery.data ?? [];

	const listInput = useMemo(
		() =>
			buildMediaListInput({
				folderId: currentFolderId,
				search: searchQuery,
				kind,
				sort,
				order,
				page,
				pageSize: viewPrefs.pageSize,
			}),
		[currentFolderId, kind, order, page, searchQuery, sort, viewPrefs.pageSize],
	);
	const mediaQuery = useQuery({
		...mediaQueries.list(client, listInput),
		placeholderData: (prev, prevQuery) => {
			const prevInput = prevQuery?.queryKey[2] as MediaListInput | undefined;
			if (!prevInput) return undefined;
			const sameScope = prevInput.folder_id === listInput.folder_id && prevInput.search === listInput.search;
			return sameScope ? prev : undefined;
		},
	});
	const detailQuery = useQuery({
		...mediaQueries.detail(client, file ?? ""),
		enabled: Boolean(file),
		retry: false,
	});

	// 존재하지 않는 폴더 주소 진입 시 루트로 복구(ADM-MED-21, 뒤로가기 루프 방지를 위해 replace 사용)
	useEffect(() => {
		if (!folder || !foldersQuery.isSuccess) return;
		if (!folders.some((item) => item.id === folder)) {
			onSearchChange({ folder: undefined, file }, { replace: true });
		}
	}, [file, folder, folders, foldersQuery.isSuccess, onSearchChange]);

	const isDetailNotFound =
		detailQuery.isError && detailQuery.error instanceof AdminClientError && detailQuery.error.code === "NOT_FOUND";

	// 존재하지 않는 파일 주소 진입 시 상세 패널 닫기(ADM-MED-22, 뒤로가기 루프 방지를 위해 replace 사용)
	useEffect(() => {
		if (!file || !isDetailNotFound) return;
		onSearchChange({ folder, file: undefined }, { replace: true });
	}, [file, folder, isDetailNotFound, onSearchChange]);

	// 폴더 전환 시 페이지 초기화(ADM-MED-27)
	const prevFolderRef = useRef(folder);
	useEffect(() => {
		if (prevFolderRef.current === folder) return;
		prevFolderRef.current = folder;
		setPage(1);
	}, [folder]);

	// 폴더·페이지·검색·필터·페이지 크기가 바뀌면 이전 선택을 초기화해 숨겨진 선택이 남지 않게 한다.
	const selectionScopeKey = `${folder ?? ""}\0${page}\0${searchQuery}\0${kind}\0${viewPrefs.pageSize}`;
	const prevSelectionScopeRef = useRef(selectionScopeKey);
	useEffect(() => {
		if (prevSelectionScopeRef.current === selectionScopeKey) return;
		prevSelectionScopeRef.current = selectionScopeKey;
		onResetSelection();
	}, [onResetSelection, selectionScopeKey]);

	const items = mediaQuery.data?.items ?? [];
	const total = mediaQuery.data?.total ?? 0;
	const paging = clampMediaPage(total, page, viewPrefs.pageSize);
	const isTransitioning = mediaQuery.isPlaceholderData;

	// 현재 열린 파일의 상세 데이터: `media.get` 도착 전에도 목록 캐시의 기본 정보로 즉시 표시해 패널 언마운트·깜빡임을 없앤다.
	const activeDetailLoaded = Boolean(file && detailQuery.data && detailQuery.data.id === file);
	const activeDetail = useMemo<MediaDetail | undefined>(() => {
		if (!file) return undefined;
		if (detailQuery.data && detailQuery.data.id === file) return detailQuery.data;
		const cached = items.find((item) => item.id === file);
		return cached ? { ...cached, uses: [] } : undefined;
	}, [detailQuery.data, file, items]);

	// 마지막 페이지의 파일을 모두 옮기거나 지웠을 때 실제 페이지 상태도 유효 쪽으로 보정한다.
	useEffect(() => {
		if (!mediaQuery.isSuccess) return;
		if (paging.page !== page) setPage(paging.page);
	}, [mediaQuery.isSuccess, page, paging.page]);

	const breadcrumbs = useMemo(() => folderPath(folders, folder), [folders, folder]);
	const parentFolderId = breadcrumbs.length >= 2 ? (breadcrumbs.at(-2)?.id ?? null) : null;
	const directFolders = useMemo(() => childFolders(folders, currentFolderId), [currentFolderId, folders]);

	const hasFilters = searchQuery.trim().length > 0 || kind !== "all";
	const showFolderShelf = paging.page === 1 && !hasFilters;
	const visibleFolders = showFolderShelf ? directFolders : [];
	const isError = mediaQuery.isError || foldersQuery.isError;
	const isInitialLoading =
		!isError && ((mediaQuery.isPending && !mediaQuery.data) || (foldersQuery.isPending && !foldersQuery.data));
	const isCompletelyEmpty =
		!isInitialLoading &&
		!isError &&
		foldersQuery.isSuccess &&
		mediaQuery.isSuccess &&
		!hasFilters &&
		items.length === 0 &&
		visibleFolders.length === 0 &&
		!folder;
	const isNoMatch = !isInitialLoading && !isError && hasFilters && items.length === 0;
	// 하위 폴더 안에 파일도 폴더도 없다: 상위 폴더로는 남기고 빈 안내만. 없는 폴더를 바로잡는 동안은 판단하지 않는다.
	const isEmptyFolder =
		!isInitialLoading &&
		!isError &&
		mediaQuery.isSuccess &&
		!isTransitioning &&
		!hasFilters &&
		items.length === 0 &&
		directFolders.length === 0 &&
		folders.some((item) => item.id === folder);
	const refetchAll = () => {
		if (mediaQuery.isError || !foldersQuery.isError) void mediaQuery.refetch();
		if (foldersQuery.isError) void foldersQuery.refetch();
	};

	const selectKind = (next: MediaKind | "all") => {
		setKind(next);
		setPage(1);
	};
	const selectSort = (nextSort: MediaSort, nextOrder: MediaOrder) => {
		setSort(nextSort);
		setOrder(nextOrder);
		setPage(1);
	};
	const submitSearch = (next: string) => {
		setSearchQuery(next);
		setPage(1);
	};
	const clearFilters = () => {
		setSearchQuery("");
		setKind("all");
		setPage(1);
	};
	const selectView = (view: MediaViewMode) => setViewPrefs({ ...viewPrefs, view });
	const selectPageSize = (pageSize: MediaPageSize) => {
		setViewPrefs({ ...viewPrefs, pageSize });
		setPage(1);
	};
	const resizeColumns = (columnWidths: Record<string, number>) => setViewPrefs({ ...viewPrefs, columnWidths });
	const resetColumnWidths = () => setViewPrefs({ ...viewPrefs, columnWidths: undefined });

	return {
		viewPrefs,
		selectView,
		selectPageSize,
		resizeColumns,
		resetColumnWidths,
		searchQuery,
		submitSearch,
		kind,
		selectKind,
		sort,
		order,
		selectSort,
		clearFilters,
		page,
		setPage,
		currentFolderId,
		folders,
		mediaQuery,
		detailQuery,
		items,
		total,
		paging,
		isTransitioning,
		activeDetail,
		activeDetailLoaded,
		breadcrumbs,
		parentFolderId,
		hasFilters,
		showFolderShelf,
		visibleFolders,
		isDetailNotFound,
		isError,
		refetchAll,
		isInitialLoading,
		isCompletelyEmpty,
		isEmptyFolder,
		isNoMatch,
	};
}
