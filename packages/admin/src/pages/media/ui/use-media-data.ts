import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { MediaDetail, MediaListInput } from "../../../data/types.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { folderPlace, listingView } from "../../../entities/folder/model/listing.ts";
import { childFolders, type FolderListing, NO_LISTING } from "../../../entities/folder/model/shelf.ts";
import { folderPath } from "../../../entities/folder/model/tree.ts";
import { useBatches } from "../../../entities/folder/ui/use-batches.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import {
	buildMediaListInput,
	type MediaKind,
	type MediaOrder,
	type MediaSort,
} from "../../../entities/media/model/media-file.ts";
import { configQueries } from "../../../entities/schema/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { queryReadState } from "../../../shared/api/query-read-state.ts";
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
}

/** 미디어 목록 · 폴더 · 상세 조회, 필터·정렬 상태, 주소 복구 훅. */
export function useMediaData({ folder, file, onSearchChange }: UseMediaDataInput) {
	const client = useAdminClient();
	// 저장소가 없는 사이트의 서버는 미디어 조회를 거절한다. 저장소가 있다고 확인한 뒤에만 읽는다.
	const configQuery = useQuery(configQueries.get(client));
	const hasStorage = configQuery.data?.storage !== undefined;
	const [viewPrefs, setViewPrefs] = usePref("mediaView");
	const [searchQuery, setSearchQuery] = useState("");
	const [kind, setKind] = useState<MediaKind | "all">("all");
	const [sort, setSort] = useState<MediaSort>("created_at");
	const [order, setOrder] = useState<MediaOrder>("desc");

	const currentFolderId = folder ?? null;
	const foldersQuery = useQuery(folderQueries.list(client, "media"));
	const folders = foldersQuery.data ?? [];

	const listInput = buildMediaListInput({ folderId: currentFolderId, search: searchQuery, kind, sort, order });
	const mediaQuery = useInfiniteQuery({
		...mediaQueries.batches(client, listInput),
		enabled: hasStorage,
		placeholderData: (prev, prevQuery) => {
			const prevInput = prevQuery?.queryKey[2] as MediaListInput | undefined;
			if (!prevInput) return undefined;
			const sameScope = prevInput.folder_id === listInput.folder_id && prevInput.search === listInput.search;
			return sameScope ? prev : undefined;
		},
	});
	const scope = JSON.stringify(listInput);
	const { items, total, failed: mediaFailed, more } = useBatches(mediaQuery, scope);
	// 목록에 이미 있는 파일은 `media.get` 도착 전에도 그 기본 정보로 패널을 바로 채운다(쓰는 곳은 도착 뒤에).
	const listedDetail = useMemo<MediaDetail | undefined>(() => {
		const listed = items.find((item) => item.id === file);
		return listed ? { ...listed, uses: [] } : undefined;
	}, [file, items]);
	const detailQuery = useQuery({
		...mediaQueries.detail(client, file ?? ""),
		enabled: hasStorage && Boolean(file),
		placeholderData: () => listedDetail,
	});

	// 존재하지 않는 폴더 주소 진입 시 루트로 복구(ADM-MED-21, 뒤로가기 루프 방지를 위해 replace 사용). 다시 읽는 중에는 판단하지 않는다.
	const place = folderPlace(currentFolderId, foldersQuery.data, foldersQuery.isFetching || foldersQuery.isError);
	useEffect(() => {
		if (place === "missing") onSearchChange({ folder: undefined, file }, { replace: true });
	}, [file, place, onSearchChange]);

	const isDetailNotFound =
		detailQuery.isError && detailQuery.error instanceof AdminClientError && detailQuery.error.code === "NOT_FOUND";

	// 존재하지 않는 파일 주소 진입 시 상세 패널 닫기(ADM-MED-22, 뒤로가기 루프 방지를 위해 replace 사용)
	useEffect(() => {
		if (!file || !isDetailNotFound) return;
		onSearchChange({ folder, file: undefined }, { replace: true });
	}, [file, folder, isDetailNotFound, onSearchChange]);

	const detailStale =
		detailQuery.isRefetchError &&
		!detailQuery.isPlaceholderData &&
		detailQuery.error instanceof AdminClientError &&
		detailQuery.error.code === "INTERNAL_ERROR";
	const isTransitioning = mediaQuery.isPlaceholderData;

	// 상세를 못 읽었을 때도 패널 제목은 목록의 파일 이름으로 남긴다.
	const activeDetail = detailQuery.data ?? (detailQuery.isError ? listedDetail : undefined);

	const breadcrumbs = useMemo(() => folderPath(folders, folder), [folders, folder]);
	const directFolders = useMemo(() => childFolders(folders, currentFolderId), [currentFolderId, folders]);

	const configFailed = configQuery.isLoadingError;
	const foldersFailed = foldersQuery.isLoadingError || (foldersQuery.isError && place === "unknown");
	const hasFilters = searchQuery.trim().length > 0 || kind !== "all";
	const folderListing = useMemo<FolderListing>(() => {
		if (hasFilters) return NO_LISTING;
		const parentFolderId = breadcrumbs.at(-2)?.id ?? null;
		return { inSubfolder: currentFolderId !== null, parentFolderId, folders: directFolders };
	}, [breadcrumbs, currentFolderId, directFolders, hasFilters]);
	const listed = listingView({
		loading: mediaQuery.isPending || foldersQuery.isPending,
		// 저장소가 있는지 알기 전에는 폴더를 못 읽었어도 불러오는 중이다.
		failed: configFailed || (hasStorage && (mediaFailed || foldersFailed)),
		correcting: place === "missing" || place === "unknown",
		transitioning: isTransitioning,
		filtering: hasFilters,
		inFolder: currentFolderId !== null,
		itemCount: items.length,
		total,
		childFolderCount: directFolders.length,
	});
	const view = configQuery.data !== undefined && !hasStorage ? "noStorage" : listed;
	const refetchAll = () => {
		// 설정을 읽고 나면 파일 목록은 저절로 읽는다.
		if (configFailed) void configQuery.refetch();
		else if (mediaFailed || !foldersQuery.isError) void mediaQuery.refetch();
		if (foldersQuery.isError) void foldersQuery.refetch();
	};

	const selectSort = (nextSort: MediaSort, nextOrder: MediaOrder) => {
		setSort(nextSort);
		setOrder(nextOrder);
	};
	const clearFilters = () => {
		setSearchQuery("");
		setKind("all");
	};
	const selectView = (view: MediaViewMode) => setViewPrefs({ ...viewPrefs, view });
	const resizeColumns = (columnWidths: Record<string, number>) => setViewPrefs({ ...viewPrefs, columnWidths });
	const resetColumnWidths = () => setViewPrefs({ ...viewPrefs, columnWidths: undefined });

	return {
		readState: queryReadState(configQuery, foldersQuery, mediaQuery),
		viewPrefs,
		selectView,
		resizeColumns,
		resetColumnWidths,
		searchQuery,
		submitSearch: setSearchQuery,
		kind,
		selectKind: setKind,
		sort,
		order,
		selectSort,
		clearFilters,
		currentFolderId,
		folders,
		detailQuery,
		items,
		total,
		/** 다음 묶음 이어 불러오기. */
		more,
		isTransitioning,
		activeDetail,
		detailStale,
		breadcrumbs,
		/** 표 · 격자 위에 서는 폴더. 거르는 중에는 없다. */
		folderListing,
		isDetailNotFound,
		view,
		/** 저장소가 있다고 확인했는지. 그 전에는 파일을 올릴 수 없다. */
		hasStorage,
		/** 선택을 비우고 스크롤을 맨 위로 올리는 범위: 조회 조건 전체(폴더 · 검색 · 종류 · 정렬). */
		selectionScope: scope,
		refetchAll,
	};
}
