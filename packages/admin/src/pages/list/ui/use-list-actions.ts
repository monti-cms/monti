import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { entryHasPublished } from "../model/rows.ts";
import type { FolderDialogState, TrashConfirmState } from "./list-dialogs.tsx";

export interface ToastNotice {
	id: number;
	message: string;
	undoIds?: string[];
}

export interface UseListActionsInput {
	collection: string;
	folderId: string | null;
	selectedLocale: string;
	onClearSelection: () => void;
}

async function runPerEntry(ids: readonly string[], action: (id: string) => Promise<unknown>) {
	let ok = 0;
	let fail = 0;
	const succeeded: string[] = [];
	for (const id of ids) {
		try {
			await action(id);
			ok += 1;
			succeeded.push(id);
		} catch {
			fail += 1;
		}
	}
	return { ok, fail, succeeded };
}

/** 목록 화면의 쓰기 작업(폴더 · 단건 · 일괄 · 확인 대화상자 · 토스트 · 되돌리기)과 중복 클릭 차단을 관리한다. */
export function useListActions({ collection, folderId, selectedLocale, onClearSelection }: UseListActionsInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const busyRef = useRef(false);
	const toastSeq = useRef(0);

	const [pending, setPending] = useState(false);
	const [folderDialog, setFolderDialog] = useState<FolderDialogState | null>(null);
	const [folderError, setFolderError] = useState<string | null>(null);
	const [moveEntry, setMoveEntry] = useState<Entry | null>(null);
	const [moveFolder, setMoveFolder] = useState<Folder | null>(null);
	const [trashConfirm, setTrashConfirm] = useState<TrashConfirmState | null>(null);
	const [toast, setToast] = useState<ToastNotice | null>(null);
	const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const showToast = useCallback((message: string, undoIds?: string[]) => {
		toastSeq.current += 1;
		setToast({ id: toastSeq.current, message, undoIds });
		if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		toastTimerRef.current = setTimeout(() => setToast(null), undoIds && undoIds.length > 0 ? 6000 : 3500);
	}, []);

	useEffect(
		() => () => {
			if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		},
		[],
	);

	const invalidateEntries = useCallback(
		() => queryClient.invalidateQueries({ queryKey: entryQueries.all }),
		[queryClient],
	);
	const invalidateFolders = useCallback(
		() => queryClient.invalidateQueries({ queryKey: folderQueries.all }),
		[queryClient],
	);

	const runLocked = useCallback(async (task: () => Promise<void>) => {
		if (busyRef.current) return;
		busyRef.current = true;
		setPending(true);
		try {
			await task();
		} finally {
			busyRef.current = false;
			setPending(false);
		}
	}, []);

	const runSingle = useCallback(
		async (task: () => Promise<void>, successMessage: string) => {
			await runLocked(async () => {
				try {
					await task();
					await invalidateEntries();
					showToast(successMessage);
				} catch (error) {
					showToast(error instanceof Error ? error.message : m.list.loadErrorTitle);
				}
			});
		},
		[invalidateEntries, m.list.loadErrorTitle, runLocked, showToast],
	);

	const submitFolder = useCallback(
		async (name: string) => {
			if (!folderDialog) return;
			await runLocked(async () => {
				setFolderError(null);
				try {
					if (folderDialog.mode === "create") {
						await client.folders.create({ scope: collection, name, parent_id: folderId });
						await invalidateFolders();
						setFolderDialog(null);
						showToast(m.list.folderCreated);
					} else if (folderDialog.folder) {
						await client.folders.update({ id: folderDialog.folder.id, name });
						await invalidateFolders();
						setFolderDialog(null);
						showToast(m.list.folderRenamed);
					}
				} catch (error) {
					if (error instanceof AdminClientError && error.code === "CONFLICT") {
						setFolderError(m.list.folderConflictError);
						return;
					}
					setFolderError(error instanceof Error ? error.message : m.list.folderConflictError);
				}
			});
		},
		[client, collection, folderDialog, folderId, invalidateFolders, m, runLocked, showToast],
	);

	const executeTrashEntries = useCallback(
		async (ids: string[]) => {
			await runLocked(async () => {
				const { ok, fail, succeeded } = await runPerEntry(ids, (id) => client.trash.move({ id }));
				await invalidateEntries();
				onClearSelection();
				const undo = succeeded.length > 0 ? succeeded : undefined;
				showToast(fail > 0 ? m.list.bulkSummary(ok, fail) : m.list.trashed(ok), undo);
			});
		},
		[client, invalidateEntries, m, onClearSelection, runLocked, showToast],
	);

	const confirmTrash = useCallback(async () => {
		const target = trashConfirm;
		if (!target) return;
		setTrashConfirm(null);
		if (target.kind === "folder") {
			await runLocked(async () => {
				try {
					await client.trash.move({ id: target.ids[0] ?? "" });
					await Promise.all([invalidateFolders(), invalidateEntries()]);
					showToast(m.list.folderTrashed, target.ids);
				} catch (error) {
					showToast(error instanceof Error ? error.message : m.list.loadErrorTitle);
				}
			});
			return;
		}
		await executeTrashEntries(target.ids);
	}, [client, executeTrashEntries, invalidateEntries, invalidateFolders, m, runLocked, showToast, trashConfirm]);

	const undoTrash = useCallback(async () => {
		const ids = toast?.undoIds;
		if (!ids || ids.length === 0) return;
		await runLocked(async () => {
			for (const id of ids) await client.trash.restore({ id });
			await Promise.all([invalidateEntries(), invalidateFolders()]);
			showToast(m.list.restored);
		});
	}, [client, invalidateEntries, invalidateFolders, m, runLocked, showToast, toast]);

	const runBulk = useCallback(
		async (ids: string[], action: (id: string) => Promise<unknown>, successMessage: string) => {
			if (ids.length === 0) return;
			await runLocked(async () => {
				const { ok, fail } = await runPerEntry(ids, action);
				await invalidateEntries();
				onClearSelection();
				showToast(fail > 0 ? m.list.bulkSummary(ok, fail) : successMessage);
			});
		},
		[invalidateEntries, m, onClearSelection, runLocked, showToast],
	);

	const moveFolderToParent = useCallback(
		async (targetId: string, targetParentId: string | null) => {
			if (targetId === targetParentId) return;
			await runLocked(async () => {
				try {
					await client.folders.update({ id: targetId, parent_id: targetParentId });
					await invalidateFolders();
					setMoveFolder(null);
					showToast(m.list.moved);
				} catch (error) {
					if (error instanceof AdminClientError && error.code === "CONFLICT") {
						showToast(m.list.folderConflictError);
						return;
					}
					showToast(error instanceof Error ? error.message : m.list.loadErrorTitle);
				}
			});
		},
		[client, invalidateFolders, m, runLocked, showToast],
	);

	return {
		pending,
		folderDialog,
		folderError,
		moveEntry,
		moveFolder,
		trashConfirm,
		toast,
		openCreateFolder: () => {
			setFolderError(null);
			setFolderDialog({ mode: "create" });
		},
		openRenameFolder: (folder: Folder) => {
			setFolderError(null);
			setFolderDialog({ mode: "rename", folder });
		},
		closeFolderDialog: () => {
			setFolderError(null);
			setFolderDialog(null);
		},
		submitFolder,
		openMoveEntry: (entry: Entry) => {
			setMoveFolder(null);
			setMoveEntry(entry);
		},
		openMoveFolder: (folder: Folder) => {
			setMoveEntry(null);
			setMoveFolder(folder);
		},
		closeMoveDialog: () => {
			setMoveEntry(null);
			setMoveFolder(null);
		},
		moveSingleToFolder: async (targetFolderId: string | null) => {
			if (moveFolder) {
				await moveFolderToParent(moveFolder.id, targetFolderId);
				return;
			}
			if (!moveEntry) return;
			await runSingle(async () => {
				await client.entries.update({ id: moveEntry.id, folder_id: targetFolderId });
				setMoveEntry(null);
			}, m.list.moved);
		},
		moveFolderToParent,
		publishOne: (entry: Entry) =>
			runSingle(
				() => client.entries.publish({ id: entry.id, locale: selectedLocale }).then(() => {}),
				m.list.published,
			),
		unpublishOne: (entry: Entry) =>
			runSingle(
				() => client.entries.unpublish({ id: entry.id, locale: selectedLocale }).then(() => {}),
				m.list.unpublished,
			),
		duplicateOne: (entry: Entry) =>
			runSingle(() => client.entries.duplicate({ id: entry.id }).then(() => {}), m.list.duplicated),
		requestTrashEntry: (entry: Entry) => {
			if (entryHasPublished(entry)) setTrashConfirm({ kind: "entry", ids: [entry.id] });
			else void executeTrashEntries([entry.id]);
		},
		requestTrashBulk: (ids: string[], hasPublished: boolean) => {
			if (ids.length === 0) return;
			if (hasPublished) setTrashConfirm({ kind: "entries", ids });
			else void executeTrashEntries(ids);
		},
		requestTrashFolder: (folder: Folder) => setTrashConfirm({ kind: "folder", ids: [folder.id], title: folder.name }),
		closeTrashConfirm: () => setTrashConfirm(null),
		confirmTrash,
		undoTrash,
		bulkPublish: (ids: string[]) =>
			runBulk(ids, (id) => client.entries.publish({ id, locale: selectedLocale }), m.list.published),
		bulkUnpublish: (ids: string[]) =>
			runBulk(ids, (id) => client.entries.unpublish({ id, locale: selectedLocale }), m.list.unpublished),
		bulkMove: (ids: string[], targetFolderId: string | null) =>
			ids.length === 0
				? Promise.resolve()
				: runSingle(async () => {
						await client.entries.update({ ids, folder_id: targetFolderId });
						onClearSelection();
					}, m.list.moved),
		moveEntriesToFolder: (ids: string[], targetFolderId: string | null) => {
			if (ids.length === 0) return Promise.resolve();
			if (ids.length === 1) {
				const id = ids[0] ?? "";
				return runSingle(async () => {
					await client.entries.update({ id, folder_id: targetFolderId });
					onClearSelection();
				}, m.list.moved);
			}
			return runSingle(async () => {
				await client.entries.update({ ids, folder_id: targetFolderId });
				onClearSelection();
			}, m.list.moved);
		},
	};
}
