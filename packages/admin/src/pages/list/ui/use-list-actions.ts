import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { entryHasPublished } from "../../../entities/entry/model/entry.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { NoticeState } from "../../../shared/lib/use-notice.ts";
import type { WriteLock } from "../../../shared/lib/use-write-lock.ts";
import { runPerEntry } from "../model/run-per-entry.ts";
import type { FolderDialogState, TrashConfirmState, UnpublishConfirmState } from "./list-dialogs.tsx";

/** 목록 화면의 알림. 되돌리기 값은 휴지통으로 보낸 id들이다. */
type ListNotice = NoticeState<string[]>;

export interface UseListActionsInput {
	collection: string;
	folderId: string | null;
	selectedLocale: string;
	/** 컬렉션을 바꿔도 남도록 바깥 `ListPage`가 갖는 잠금과 알림. */
	lock: WriteLock;
	notice: ListNotice;
	onClearSelection: () => void;
	onDeselectId: (id: string) => void;
}

export type ListActions = ReturnType<typeof useListActions>;

/** 목록 화면의 쓰기 작업(폴더 · 단건 · 일괄 · 확인 대화상자 · 토스트 · 되돌리기)과 중복 클릭 차단을 관리한다. */
export function useListActions({
	collection,
	folderId,
	selectedLocale,
	lock,
	notice,
	onClearSelection,
	onDeselectId,
}: UseListActionsInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const { run: runLocked } = lock;
	const { show: showToast } = notice;

	const [folderDialog, setFolderDialog] = useState<FolderDialogState | null>(null);
	const [folderError, setFolderError] = useState<string | null>(null);
	// 방금 만들거나 이름을 바꾼 폴더: 폴더가 접혀 있어도 보이게 한다.
	const [savedFolderId, setSavedFolderId] = useState<string | null>(null);
	const [moveEntry, setMoveEntry] = useState<Entry | null>(null);
	const [moveFolder, setMoveFolder] = useState<Folder | null>(null);
	const [trashConfirm, setTrashConfirm] = useState<TrashConfirmState | null>(null);
	const [unpublishConfirm, setUnpublishConfirm] = useState<UnpublishConfirmState | null>(null);

	const invalidateEntries = useCallback(
		() => queryClient.invalidateQueries({ queryKey: entryQueries.all }),
		[queryClient],
	);
	const invalidateFolders = useCallback(
		() => queryClient.invalidateQueries({ queryKey: folderQueries.all }),
		[queryClient],
	);

	// 잠금 없이 실행하는 본문들. 잠금은 바깥에서 한 번만 얻는다(잠금은 다시 들어갈 수 없다).
	const single = useCallback(
		async (task: () => Promise<void>, successMessage: string) => {
			try {
				await task();
				await invalidateEntries();
				showToast(successMessage);
			} catch (error) {
				showToast(errorMessage(m, error));
			}
		},
		[invalidateEntries, m, showToast],
	);
	const runSingle = useCallback(
		async (task: () => Promise<void>, successMessage: string) => {
			await runLocked(() => single(task, successMessage));
		},
		[runLocked, single],
	);

	const submitFolder = useCallback(
		async (name: string) => {
			if (!folderDialog) return;
			await runLocked(async () => {
				setFolderError(null);
				try {
					if (folderDialog.mode === "create") {
						const created = await client.folders.create({ scope: collection, name, parent_id: folderId });
						setSavedFolderId(created.id);
						await invalidateFolders();
						setFolderDialog(null);
						showToast(m.list.folderCreated);
					} else if (folderDialog.folder) {
						await client.folders.update({ id: folderDialog.folder.id, name });
						setSavedFolderId(folderDialog.folder.id);
						await invalidateFolders();
						setFolderDialog(null);
						showToast(m.list.folderRenamed);
					}
				} catch (error) {
					if (error instanceof AdminClientError && error.code === "CONFLICT") {
						setFolderError(m.list.folderConflictError);
						return;
					}
					setFolderError(errorMessage(m, error));
				}
			});
		},
		[client, collection, folderDialog, folderId, invalidateFolders, m, runLocked, showToast],
	);

	const trashEntries = useCallback(
		async (ids: string[]) => {
			const { ok, fail, succeeded } = await runPerEntry(ids, (id) => client.trash.move({ id }));
			await invalidateEntries();
			onClearSelection();
			const undo = succeeded.length > 0 ? succeeded : undefined;
			showToast(fail > 0 ? m.list.bulkSummary(ok, fail) : m.list.trashed(ok), undo);
		},
		[client, invalidateEntries, m, onClearSelection, showToast],
	);
	const executeTrashEntries = useCallback(
		async (ids: string[]) => {
			await runLocked(() => trashEntries(ids));
		},
		[runLocked, trashEntries],
	);

	const trashFolder = useCallback(
		async (id: string) => {
			try {
				await client.trash.move({ id });
				await Promise.all([invalidateFolders(), invalidateEntries()]);
				showToast(m.list.folderTrashed, [id]);
			} catch (error) {
				showToast(errorMessage(m, error));
			}
		},
		[client, invalidateEntries, invalidateFolders, m, showToast],
	);

	// 잠금을 얻은 다음에 창을 닫는다. 잠겨 있으면 창이 열린 채 남는다.
	const confirmTrash = useCallback(async () => {
		const target = trashConfirm;
		if (!target) return;
		await runLocked(async () => {
			setTrashConfirm(null);
			if (target.kind === "folder") await trashFolder(target.ids[0] ?? "");
			else await trashEntries(target.ids);
		});
	}, [runLocked, trashConfirm, trashEntries, trashFolder]);

	const undoTrash = useCallback(async () => {
		const ids = notice.notice?.undo;
		if (!ids || ids.length === 0) return;
		await runLocked(async () => {
			const { ok, fail } = await runPerEntry(ids, (id) => client.trash.restore({ id }));
			await Promise.all([invalidateEntries(), invalidateFolders()]);
			showToast(fail > 0 ? m.list.bulkSummary(ok, fail) : m.list.restored);
		});
	}, [client, invalidateEntries, invalidateFolders, m, notice.notice, runLocked, showToast]);

	const bulk = useCallback(
		async (ids: string[], action: (id: string) => Promise<unknown>, successMessage: string) => {
			const { ok, fail } = await runPerEntry(ids, action);
			await invalidateEntries();
			onClearSelection();
			showToast(fail > 0 ? m.list.bulkSummary(ok, fail) : successMessage);
		},
		[invalidateEntries, m, onClearSelection, showToast],
	);
	const runBulk = useCallback(
		async (ids: string[], action: (id: string) => Promise<unknown>, successMessage: string) => {
			if (ids.length === 0) return;
			await runLocked(() => bulk(ids, action, successMessage));
		},
		[bulk, runLocked],
	);

	const moveFolderToParent = useCallback(
		async (targetId: string, targetParentId: string | null) => {
			if (targetId === targetParentId) return;
			await runLocked(async () => {
				try {
					await client.folders.update({ id: targetId, parent_id: targetParentId });
					await invalidateFolders();
					setMoveFolder(null);
					showToast(m.list.folderMoved);
				} catch (error) {
					if (error instanceof AdminClientError && error.code === "CONFLICT") {
						showToast(m.list.folderConflictError);
						return;
					}
					showToast(errorMessage(m, error));
				}
			});
		},
		[client, invalidateFolders, m, runLocked, showToast],
	);

	// 창을 연 순간의 언어로 보낸다. 잠금을 얻은 다음에 창을 닫는다.
	const confirmUnpublish = useCallback(async () => {
		const target = unpublishConfirm;
		if (!target || target.ids.length === 0) return;
		const { locale } = target;
		await runLocked(async () => {
			setUnpublishConfirm(null);
			if (target.bulk) {
				await bulk(target.ids, (id) => client.entries.unpublish({ id, locale }), m.list.unpublished);
				return;
			}
			const id = target.ids[0] ?? "";
			await single(() => client.entries.unpublish({ id, locale }).then(() => {}), m.list.unpublished);
		});
	}, [bulk, client, m.list.unpublished, runLocked, single, unpublishConfirm]);

	const moveEntries = (ids: string[], targetFolderId: string | null) => {
		if (ids.length === 0) return Promise.resolve();
		const [first] = ids;
		return runSingle(async () => {
			if (ids.length === 1 && first) await client.entries.update({ id: first, folder_id: targetFolderId });
			else await client.entries.update({ ids, folder_id: targetFolderId });
			onClearSelection();
		}, m.list.moved);
	};

	return {
		pending: lock.pending,
		savedFolderId,
		folderDialog,
		folderError,
		moveEntry,
		moveFolder,
		trashConfirm,
		unpublishConfirm,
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
			const movedId = moveEntry.id;
			await runSingle(async () => {
				await client.entries.update({ id: movedId, folder_id: targetFolderId });
				onDeselectId(movedId);
				setMoveEntry(null);
			}, m.list.moved);
		},
		moveFolderToParent,
		publishOne: (entry: Entry) =>
			runSingle(
				() => client.entries.publish({ id: entry.id, locale: selectedLocale }).then(() => {}),
				m.list.published,
			),
		unpublishOne: (entry: Entry) => setUnpublishConfirm({ ids: [entry.id], bulk: false, locale: selectedLocale }),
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
		requestTrashFolder: (folder: Folder) => setTrashConfirm({ kind: "folder", ids: [folder.id] }),
		closeTrashConfirm: () => setTrashConfirm(null),
		confirmTrash,
		closeUnpublishConfirm: () => setUnpublishConfirm(null),
		confirmUnpublish,
		undoTrash,
		bulkPublish: (ids: string[]) =>
			runBulk(ids, (id) => client.entries.publish({ id, locale: selectedLocale }), m.list.published),
		bulkUnpublish: (ids: string[]) => {
			if (ids.length > 0) setUnpublishConfirm({ ids, bulk: true, locale: selectedLocale });
		},
		moveEntries,
	};
}
