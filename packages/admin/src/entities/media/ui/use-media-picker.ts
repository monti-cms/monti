import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { MediaItem } from "../../../data/types.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { queryReadState } from "../../../shared/api/query-read-state.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { folderQueries } from "../../folder/api/queries.ts";
import { childFolders } from "../../folder/model/shelf.ts";
import { folderPath } from "../../folder/model/tree.ts";
import { useBatches } from "../../folder/ui/use-batches.ts";
import { useCanReadMedia } from "../../schema/ui/use-can-read-media.ts";
import { mediaQueries } from "../api/queries.ts";
import { type UploadFailureReport, uploadEach } from "../api/upload.ts";
import { buildMediaListInput, type MediaKind } from "../model/media-file.ts";
import { useMediaLibrary } from "./media-library.tsx";

export interface MediaPickerMode {
	/** 이미지만 고르고 올린다(본문 `image` 블록). 종류 필터가 이미지로 고정된다. */
	imageOnly?: boolean;
	/** 여러 개를 함께 고른다(다건 미디어 필드). */
	many?: boolean;
}

/** 피커가 보고 있는 자리: 폴더 · 검색어 · 종류. */
function usePickerPlace(imageOnly: boolean) {
	const client = useAdminClient();
	const [folderId, setFolderId] = useState<string | null>(null);
	const [search, setSearch] = useState("");
	const [kind, setKind] = useState<MediaKind | "all">(imageOnly ? "image" : "all");
	const folders = useQuery(folderQueries.list(client, "media"));
	const listInput = buildMediaListInput({ folderId, search, kind, sort: "created_at", order: "desc" });
	const canRead = useCanReadMedia();
	const list = useInfiniteQuery({
		...mediaQueries.batches(client, listInput),
		enabled: canRead === true,
		placeholderData: keepPreviousData,
	});
	const { items, more } = useBatches(list, JSON.stringify(listInput));
	const readState = queryReadState(folders, list);
	const allFolders = folders.data ?? [];
	const browsing = search === "";
	return {
		folderId,
		search,
		kind,
		breadcrumbs: folderId ? folderPath(allFolders, folderId) : [],
		folderListing: {
			inSubfolder: browsing && folderId !== null,
			parentFolderId: allFolders.find((folder) => folder.id === folderId)?.parent_id ?? null,
			folders: browsing ? childFolders(allFolders, folderId) : [],
		},
		items,
		more,
		isLoading: list.isPending && canRead !== false,
		isError: readState.initialError,
		readState,
		retry: readState.retryFailed,
		openFolder: (next: string | null) => {
			setFolderId(next);
			setSearch("");
		},
		submitSearch: setSearch,
		selectKind: setKind,
		/** 방금 올린 파일이 보이는 자리로 간다: 지금 폴더에서 검색과 종류 필터 없이. */
		showUploaded: () => {
			setSearch("");
			if (!imageOnly) setKind("all");
		},
	};
}

/** 피커 한 번의 상태: 보고 있는 자리, 고른 파일(고른 차례대로), 올리는 중인지와 올리기 오류. */
export function useMediaPicker({ imageOnly = false, many = false }: MediaPickerMode) {
	const m = useMessages();
	const library = useMediaLibrary();
	const place = usePickerPlace(imageOnly);
	const [picked, setPicked] = useState<readonly MediaItem[]>([]);
	const uploadLock = useWriteLock();
	const [uploadError, setUploadError] = useState<string | null>(null);
	const [uploadFailure, setUploadFailure] = useState<UploadFailureReport | null>(null);

	const pick = (item: MediaItem, checked = true) =>
		setPicked((was) => {
			const rest = many ? was.filter((each) => each.id !== item.id) : [];
			return checked ? [...rest, item] : rest;
		});

	async function upload(files: readonly File[]) {
		if (uploadLock.pending || files.length === 0) return;
		setUploadError(null);
		setUploadFailure(null);
		if (imageOnly && files.some((file) => !file.type.startsWith("image/"))) {
			setUploadError(m.media.picker.imageOnly);
			return;
		}
		await uploadLock.run(async () => {
			const { uploaded, failed } = await uploadEach(files, async (file) => {
				const item = await library.upload(file, { folderId: place.folderId });
				pick(item);
				return item;
			});
			if (uploaded.length > 0) place.showUploaded();
			if (failed.length > 0) setUploadFailure({ succeeded: uploaded.length, failed });
		});
	}

	return {
		...place,
		previews: library.previews,
		remember: library.remember,
		picked,
		pick,
		uploading: uploadLock.pending,
		uploadError,
		uploadFailure,
		dismissUploadFailure: () => setUploadFailure(null),
		upload,
	};
}
