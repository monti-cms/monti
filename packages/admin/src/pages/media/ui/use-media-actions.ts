import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import type { FolderDialogState } from "../../../entities/folder/ui/folder-dialogs.tsx";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { replaceMediaFile, type UploadTransport, uploadMediaFile } from "../../../entities/media/api/upload.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type MediaToastState, useMediaTrash } from "./use-media-trash.ts";

export interface UseMediaActionsInput {
	currentFolderId: string | null;
	activeFileId?: string;
	uploadTransport?: UploadTransport;
	onClearSelection: () => void;
	onSetSelectedIds: (ids: readonly string[]) => void;
	onCloseDetailAfterTrash: () => void;
	onExitTrashedFolder: (folderId: string) => void;
}

/** 미디어 화면의 쓰기 작업(폴더·업로드·수정·교체·휴지통·되돌리기)과 중복 클릭 차단. */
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

	const [pending, setPending] = useState(false);
	const pendingRef = useRef(false);
	const [toast, setToast] = useState<MediaToastState | null>(null);
	const [folderDialog, setFolderDialog] = useState<FolderDialogState | null>(null);
	const [folderError, setFolderError] = useState<string | null>(null);
	const [moveTarget, setMoveTarget] = useState<{ kind: "folder" | "file"; id: string; folderId: string | null } | null>(
		null,
	);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const showToast = useCallback((next: MediaToastState) => {
		if (timerRef.current) clearTimeout(timerRef.current);
		setToast(next);
		timerRef.current = setTimeout(() => setToast(null), 4500);
	}, []);

	useEffect(() => {
		return () => {
			if (timerRef.current) clearTimeout(timerRef.current);
		};
	}, []);

	const invalidateAll = useCallback(async () => {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: mediaQueries.all }),
			queryClient.invalidateQueries({ queryKey: folderQueries.list(client, "media").queryKey }),
		]);
	}, [client, queryClient]);

	const runGuarded = useCallback(async (task: () => Promise<void>) => {
		if (pendingRef.current) return;
		pendingRef.current = true;
		setPending(true);
		try {
			await task();
		} finally {
			pendingRef.current = false;
			setPending(false);
		}
	}, []);

	const trash = useMediaTrash({
		activeFileId,
		toast,
		runGuarded,
		invalidateAll,
		showToast,
		onSetSelectedIds,
		onCloseDetailAfterTrash,
		onExitTrashedFolder,
	});

	const handleFolderSubmit = useCallback(
		async (name: string) => {
			if (!folderDialog) return;
			await runGuarded(async () => {
				try {
					if (folderDialog.mode === "create") {
						await client.folders.create({ scope: "media", name, parent_id: currentFolderId });
						showToast({ message: m.list.folderCreated });
					} else if (folderDialog.folder) {
						await client.folders.update({ id: folderDialog.folder.id, name });
						showToast({ message: m.list.folderRenamed });
					}
					setFolderDialog(null);
					setFolderError(null);
					await invalidateAll();
				} catch (error) {
					if (error instanceof AdminClientError && error.code === "CONFLICT") {
						setFolderError(m.list.folderConflictError);
						return;
					}
					showToast({ message: m.errors.unknown });
				}
			});
		},
		[client, currentFolderId, folderDialog, invalidateAll, m, runGuarded, showToast],
	);

	const handleMoveSelect = useCallback(
		async (targetFolderId: string | null) => {
			if (!moveTarget) return;
			await runGuarded(async () => {
				try {
					if (moveTarget.kind === "folder") {
						await client.folders.update({ id: moveTarget.id, parent_id: targetFolderId });
						showToast({ message: m.list.folderMoved });
					} else {
						await client.media.update({ id: moveTarget.id, folder_id: targetFolderId });
						showToast({ message: m.media.moved });
					}
					setMoveTarget(null);
					await invalidateAll();
				} catch {
					showToast({ message: m.errors.unknown });
				}
			});
		},
		[client, invalidateAll, m, moveTarget, runGuarded, showToast],
	);

	const handleUploadFiles = useCallback(
		async (files: readonly File[]) => {
			if (files.length === 0) return;
			await runGuarded(async () => {
				let succeeded = 0;
				const failedNames: string[] = [];
				for (const file of files) {
					try {
						await uploadMediaFile(client, file, { folderId: currentFolderId, transport: uploadTransport });
						succeeded += 1;
					} catch {
						failedNames.push(file.name);
					}
				}
				if (succeeded > 0) await invalidateAll();
				if (failedNames.length > 0) {
					showToast({ message: m.media.uploadPartialError(succeeded, failedNames) });
				} else if (succeeded > 0) {
					showToast({ message: m.media.uploaded(succeeded) });
				}
			});
		},
		[client, currentFolderId, invalidateAll, m, runGuarded, showToast, uploadTransport],
	);

	const handleRenameFile = useCallback(
		async (id: string, filename: string): Promise<boolean> => {
			let ok = false;
			await runGuarded(async () => {
				try {
					await client.media.update({ id, filename });
					await invalidateAll();
					showToast({ message: m.media.renamed });
					ok = true;
				} catch {
					showToast({ message: m.errors.unknown });
				}
			});
			return ok;
		},
		[client, invalidateAll, m, runGuarded, showToast],
	);

	const handleMoveFile = useCallback(
		async (id: string, folderId: string | null) => {
			await runGuarded(async () => {
				try {
					await client.media.update({ id, folder_id: folderId });
					await invalidateAll();
					showToast({ message: m.media.moved });
				} catch {
					showToast({ message: m.errors.unknown });
				}
			});
		},
		[client, invalidateAll, m, runGuarded, showToast],
	);

	const handleReplaceFile = useCallback(
		async (id: string, file: File) => {
			await runGuarded(async () => {
				try {
					await replaceMediaFile(client, id, file, { transport: uploadTransport });
					await invalidateAll();
					showToast({ message: m.media.replaced });
				} catch {
					showToast({ message: m.media.uploadError(file.name) });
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
					showToast({ message: m.media.moved });
				} catch {
					showToast({ message: m.errors.unknown });
				}
			});
		},
		[client, invalidateAll, m, onClearSelection, runGuarded, showToast],
	);

	return {
		pending,
		toast,
		folderDialog,
		folderError,
		moveTarget,
		...trash,
		openCreateFolder: () => {
			setFolderError(null);
			setFolderDialog({ mode: "create" });
		},
		openRenameFolder: (folder: Folder) => {
			setFolderError(null);
			setFolderDialog({ mode: "rename", folder });
		},
		closeFolderDialog: () => {
			setFolderDialog(null);
			setFolderError(null);
		},
		openMoveFolder: (folder: Folder) => setMoveTarget({ kind: "folder", id: folder.id, folderId: folder.parent_id }),
		openMoveFile: (id: string, folderId: string | null) => setMoveTarget({ kind: "file", id, folderId }),
		closeMoveDialog: () => setMoveTarget(null),
		handleFolderSubmit,
		handleMoveSelect,
		handleUploadFiles,
		handleRenameFile,
		handleMoveFile,
		handleReplaceFile,
		handleBulkMove,
	};
}
