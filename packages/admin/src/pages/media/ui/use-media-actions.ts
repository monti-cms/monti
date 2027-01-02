import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Folder, MediaItem } from "../../../data/types.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { type MoveRequest, moveRequest } from "../../../entities/folder/model/mixed-selection.ts";
import { useFolderActions } from "../../../entities/folder/ui/use-folder-actions.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import {
	replaceMediaFile,
	type UploadFailureReport,
	uploadEach,
	uploadMediaFile,
} from "../../../entities/media/api/upload.ts";
import { trashQueries } from "../../../entities/trash/api/queries.ts";
import { useAdminClient, useUploadTransport } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useNotice } from "../../../shared/lib/use-notice.ts";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { useMediaTrash } from "./use-media-trash.ts";

export interface UseMediaActionsInput {
	currentFolderId: string | null;
	onDeselect: (ids: readonly string[]) => void;
	onFilesTrashed: (ids: readonly string[]) => void;
}

/**
 * 미디어 화면의 쓰기 작업(폴더·업로드·수정·교체·휴지통·되돌리기)과 중복 클릭 차단.
 * 짧은 쓰기는 `writeLock` 하나를 같이 쓰고, 업로드는 `uploadLock`을 따로 써서 업로드 중에도 다른 작업을 할 수 있다.
 */
export function useMediaActions({ currentFolderId, onDeselect, onFilesTrashed }: UseMediaActionsInput) {
	const client = useAdminClient();
	const transport = useUploadTransport();
	const queryClient = useQueryClient();
	const m = useMessages();

	const writeLock = useWriteLock();
	const uploadLock = useWriteLock();
	const notice = useNotice<readonly string[]>({ plainMs: 4500, undoMs: 4500 });
	const { run: runGuarded } = writeLock;
	const { show: showToast, showAfterUndo } = notice;
	const [moving, setMoving] = useState<MoveRequest | null>(null);
	const [uploadFailure, setUploadFailure] = useState<UploadFailureReport | null>(null);
	const invalidateAll = useCallback(async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: mediaQueries.all }),
			queryClient.invalidateQueries({ queryKey: folderQueries.list(client, "media").queryKey }),
			queryClient.invalidateQueries({ queryKey: trashQueries.all }),
		]);
	}, [client, queryClient]);
	const folders = useFolderActions({
		scope: "media",
		lock: writeLock,
		notify: showToast,
		invalidate: invalidateAll,
		items: {
			move: ([first = "", ...rest], folder_id) =>
				client.media.update(rest.length === 0 ? { id: first, folder_id } : { ids: [first, ...rest], folder_id }),
			movedMessage: m.media.moved,
		},
	});

	const trash = useMediaTrash({
		notice: notice.notice,
		runGuarded,
		invalidateAll,
		showToast,
		trashFolder: folders.trash,
		onDeselect,
		onFilesTrashed,
	});

	const handleMoveSelect = async (targetFolderId: string | null) => {
		if (!moving) return;
		await folders.move(moving, targetFolderId, (ids) => {
			setMoving(null);
			onDeselect(ids);
		});
	};

	const handleUploadFiles = useCallback(
		async (files: readonly File[]) => {
			if (files.length === 0) return;
			// 올리기를 시작한 순간의 폴더에 올린다.
			const folderId = currentFolderId;
			await uploadLock.run(async () => {
				setUploadFailure(null);
				const { uploaded, failed } = await uploadEach(files, (file) =>
					uploadMediaFile(client, file, { folderId, transport }),
				);
				const succeeded = uploaded.length;
				if (succeeded > 0) await invalidateAll();
				if (failed.length > 0) {
					setUploadFailure({ succeeded, failed });
				} else if (succeeded > 0) {
					showAfterUndo(m.media.uploaded(succeeded));
				}
			});
		},
		[client, currentFolderId, invalidateAll, m, showAfterUndo, transport, uploadLock.run],
	);

	const handleRenameFile = useCallback(
		async (id: string, filename: string): Promise<boolean> => {
			let ok = false;
			await runGuarded(async () => {
				try {
					await client.media.update({ id, filename });
					await invalidateAll();
					showToast(m.media.renamed);
					ok = true;
				} catch (error) {
					showToast(errorMessage(m, error));
				}
			});
			return ok;
		},
		[client, invalidateAll, m, runGuarded, showToast],
	);

	const handleReplaceFile = useCallback(
		async (id: string, file: File) => {
			await runGuarded(async () => {
				try {
					await replaceMediaFile(client, id, file, { transport });
					await invalidateAll();
					showToast(m.media.replaced);
				} catch {
					showToast(m.media.uploadError(file.name));
				}
			});
		},
		[client, invalidateAll, m, runGuarded, showToast, transport],
	);

	return {
		pending: writeLock.pending,
		uploadPending: uploadLock.pending,
		uploadFailure,
		dismissUploadFailure: () => setUploadFailure(null),
		notice: notice.notice,
		folders,
		moving,
		...trash,
		// 창을 연 순간의 폴더에 만든다.
		openCreateFolder: () => folders.openCreate(currentFolderId),
		openMove: (picked: readonly Folder[], files: readonly MediaItem[]) => setMoving(moveRequest(picked, files)),
		closeMoveDialog: () => setMoving(null),
		handleMoveSelect,
		handleUploadFiles,
		handleRenameFile,
		handleReplaceFile,
	};
}
