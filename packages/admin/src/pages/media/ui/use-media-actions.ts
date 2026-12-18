import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { useFolderActions } from "../../../entities/folder/ui/use-folder-actions.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { replaceMediaFile, type UploadTransport, uploadMediaFile } from "../../../entities/media/api/upload.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useNotice } from "../../../shared/lib/use-notice.ts";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { useMediaTrash } from "./use-media-trash.ts";

export interface UseMediaActionsInput {
	currentFolderId: string | null;
	activeFileId?: string;
	uploadTransport?: UploadTransport;
	onClearSelection: () => void;
	onSetSelectedIds: (ids: readonly string[]) => void;
	onCloseDetailAfterTrash: () => void;
	onExitTrashedFolder: (folderId: string) => void;
}

/**
 * 미디어 화면의 쓰기 작업(폴더·업로드·수정·교체·휴지통·되돌리기)과 중복 클릭 차단.
 * 짧은 쓰기는 `writeLock` 하나를 같이 쓰고, 업로드는 `uploadLock`을 따로 써서 업로드 중에도 다른 작업을 할 수 있다.
 */
export function useMediaActions({
	currentFolderId,
	activeFileId,
	uploadTransport,
	onClearSelection,
	onSetSelectedIds,
	onCloseDetailAfterTrash,
	onExitTrashedFolder,
}: UseMediaActionsInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();

	const writeLock = useWriteLock();
	const uploadLock = useWriteLock();
	const notice = useNotice<readonly string[]>({ plainMs: 4500, undoMs: 4500 });
	const { run: runGuarded } = writeLock;
	const showToast = notice.show;
	const [moveTarget, setMoveTarget] = useState<{ kind: "folder" | "file"; id: string; folderId: string | null } | null>(
		null,
	);
	const invalidateAll = useCallback(async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: mediaQueries.all }),
			queryClient.invalidateQueries({ queryKey: folderQueries.list(client, "media").queryKey }),
		]);
	}, [client, queryClient]);
	const folders = useFolderActions({ scope: "media", lock: writeLock, notify: showToast, invalidate: invalidateAll });

	const trash = useMediaTrash({
		activeFileId,
		notice: notice.notice,
		runGuarded,
		invalidateAll,
		showToast,
		trashFolder: folders.trash,
		onSetSelectedIds,
		onCloseDetailAfterTrash,
		onExitTrashedFolder,
	});

	const handleMoveSelect = useCallback(
		async (targetFolderId: string | null) => {
			if (!moveTarget) return;
			if (moveTarget.kind === "folder") {
				if (await folders.move(moveTarget.id, targetFolderId)) setMoveTarget(null);
				return;
			}
			await runGuarded(async () => {
				try {
					await client.media.update({ id: moveTarget.id, folder_id: targetFolderId });
					showToast(m.media.moved);
					setMoveTarget(null);
					await invalidateAll();
				} catch (error) {
					showToast(errorMessage(m, error));
				}
			});
		},
		[client, folders.move, invalidateAll, m, moveTarget, runGuarded, showToast],
	);

	const handleUploadFiles = useCallback(
		async (files: readonly File[]) => {
			if (files.length === 0) return;
			// 올리기를 시작한 순간의 폴더에 올린다.
			const folderId = currentFolderId;
			await uploadLock.run(async () => {
				let succeeded = 0;
				const failedNames: string[] = [];
				for (const file of files) {
					try {
						await uploadMediaFile(client, file, { folderId, transport: uploadTransport });
						succeeded += 1;
					} catch {
						failedNames.push(file.name);
					}
				}
				if (succeeded > 0) await invalidateAll();
				if (failedNames.length > 0) {
					showToast(m.media.uploadPartialError(succeeded, failedNames));
				} else if (succeeded > 0) {
					showToast(m.media.uploaded(succeeded));
				}
			});
		},
		[client, currentFolderId, invalidateAll, m, showToast, uploadLock.run, uploadTransport],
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
					await replaceMediaFile(client, id, file, { transport: uploadTransport });
					await invalidateAll();
					showToast(m.media.replaced);
				} catch {
					showToast(m.media.uploadError(file.name));
				}
			});
		},
		[client, invalidateAll, m, runGuarded, showToast, uploadTransport],
	);

	const handleBulkMove = useCallback(
		async (ids: readonly string[], folderId: string | null) => {
			if (ids.length === 0) return;
			await runGuarded(async () => {
				try {
					await client.media.update({ ids: [...ids], folder_id: folderId });
					onClearSelection();
					await invalidateAll();
					showToast(m.media.moved);
				} catch (error) {
					showToast(errorMessage(m, error));
				}
			});
		},
		[client, invalidateAll, m, onClearSelection, runGuarded, showToast],
	);

	return {
		pending: writeLock.pending,
		uploadPending: uploadLock.pending,
		notice: notice.notice,
		folders,
		moveTarget,
		...trash,
		// 창을 연 순간의 폴더에 만든다.
		openCreateFolder: () => folders.openCreate(currentFolderId),
		openMoveFolder: (folder: Folder) => setMoveTarget({ kind: "folder", id: folder.id, folderId: folder.parent_id }),
		openMoveFile: (id: string, folderId: string | null) => setMoveTarget({ kind: "file", id, folderId }),
		closeMoveDialog: () => setMoveTarget(null),
		handleMoveSelect,
		handleUploadFiles,
		handleRenameFile,
		handleReplaceFile,
		handleBulkMove,
	};
}
