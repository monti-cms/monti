import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { folderPath } from "../../../entities/folder/model/tree.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { usePref } from "../../../shared/settings/prefs.ts";
import {
	buildMediaListInput,
	clampMediaPage,
	type MediaKind,
	type MediaOrder,
	type MediaSort,
} from "../model/media-model.ts";
export interface MediaSearchState {
	folder?: string;
	file?: string;
}

export interface UseMediaDataInput {
	folder?: string;
	file?: string;
	onSearchChange: (next: MediaSearchState) => void;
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
	const mediaQuery = useQuery(mediaQueries.list(client, listInput));
	const detailQuery = useQuery({
		...mediaQueries.detail(client, file ?? ""),
		enabled: Boolean(file),
		retry: false,
	});

	// 존재하지 않는 폴더 주소 진입 시 루트로 복구(ADM-MED-21)
	useEffect(() => {
		if (!folder || !foldersQuery.isSuccess) return;
		if (!folders.some((item) => item.id === folder)) {
			onSearchChange({ folder: undefined, file });
		}
	}, [file, folder, folders, foldersQuery.isSuccess, onSearchChange]);

	// 존재하지 않는 파일 주소 진입 시 상세 패널 닫기(ADM-MED-22)
	useEffect(() => {
		if (!file || !detailQuery.isError) return;
		if (detailQuery.error instanceof AdminClientError && detailQuery.error.code === "NOT_FOUND") {
			onSearchChange({ folder, file: undefined });
		}
	}, [detailQuery.error, detailQuery.isError, file, folder, onSearchChange]);

	// 폴더 전환 시 선택 및 페이지 초기화(ADM-MED-27)
	const prevFolderRef = useRef(folder);
	useEffect(() => {
		if (prevFolderRef.current === folder) return;
		prevFolderRef.current = folder;
		onResetSelection();
		setPage(1);
	}, [folder, onResetSelection]);

	const items = mediaQuery.data?.items ?? [];
	const total = mediaQuery.data?.total ?? 0;
	const paging = clampMediaPage(total, page, viewPrefs.pageSize);

	// 마지막 페이지의 파일을 모두 옮기거나 지웠을 때 실제 페이지 상태도 유효 쪽으로 보정한다.
	useEffect(() => {
		if (!mediaQuery.isSuccess) return;
		if (paging.page !== page) setPage(paging.page);
	}, [mediaQuery.isSuccess, page, paging.page]);

	const breadcrumbs = useMemo(() => folderPath(folders, folder), [folders, folder]);
	const parentFolderId = breadcrumbs.length >= 2 ? (breadcrumbs.at(-2)?.id ?? null) : null;
	const directFolders = useMemo(
		() => folders.filter((item) => item.parent_id === currentFolderId),
		[currentFolderId, folders],
	);

	const hasFilters = searchQuery.trim().length > 0 || kind !== "all";
	const showFolderShelf = paging.page === 1 && !hasFilters;
	const visibleFolders = showFolderShelf ? directFolders : [];
	const isInitialLoading = mediaQuery.isPending && !mediaQuery.data;
	const isCompletelyEmpty =
		!isInitialLoading &&
		!mediaQuery.isError &&
		!hasFilters &&
		items.length === 0 &&
		visibleFolders.length === 0 &&
		!folder;
	const isNoMatch = !isInitialLoading && !mediaQuery.isError && hasFilters && items.length === 0;

	return {
		viewPrefs,
		setViewPrefs,
		searchQuery,
		setSearchQuery,
		kind,
		setKind,
		sort,
		setSort,
		order,
		setOrder,
		page,
		setPage,
		currentFolderId,
		folders,
		mediaQuery,
		detailQuery,
		items,
		total,
		paging,
		breadcrumbs,
		parentFolderId,
		hasFilters,
		showFolderShelf,
		visibleFolders,
		isInitialLoading,
		isCompletelyEmpty,
		isNoMatch,
	};
}
