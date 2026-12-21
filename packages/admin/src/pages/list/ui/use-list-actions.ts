import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { entryHasPublished } from "../../../entities/entry/model/entry.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { useFolderActions } from "../../../entities/folder/ui/use-folder-actions.ts";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { runPerEntry } from "../../../shared/lib/run-per-entry.ts";
import type { NoticeState } from "../../../shared/lib/use-notice.ts";
import type { WriteLock } from "../../../shared/lib/use-write-lock.ts";
import type { TrashConfirmState, UnpublishConfirmState } from "./list-dialogs.tsx";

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
	const copy = usePublishCopy();
	const { run: runLocked } = lock;
	const { show: showToast } = notice;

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
	const invalidateAll = useCallback(
		() => Promise.all([invalidateFolders(), invalidateEntries()]),
		[invalidateEntries, invalidateFolders],
	);
	const folders = useFolderActions({ scope: collection, lock, notify: showToast, invalidate: invalidateAll });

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

	// 잠금을 얻은 다음에 창을 닫는다. 잠겨 있으면 창이 열린 채 남는다.
	const confirmTrash = useCallback(async () => {
		const target = trashConfirm;
		if (!target) return;
		await runLocked(async () => {
			setTrashConfirm(null);
			if (target.kind === "folder") await folders.trash(target.ids[0] ?? "");
			else await trashEntries(target.ids);
		});
	}, [folders.trash, runLocked, trashConfirm, trashEntries]);

	const undoTrash = useCallback(async () => {
		const ids = notice.notice?.undo;
		if (!ids || ids.length === 0) return;
		await runLocked(async () => {
			const { ok, fail } = await runPerEntry(ids, (id) => client.trash.restore({ id }));
			await invalidateAll();
			showToast(fail > 0 ? m.list.bulkSummary(ok, fail) : m.list.restored);
		});
	}, [client, invalidateAll, m, notice.notice, runLocked, showToast]);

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

	const moveFolderToParent = async (id: string, parentId: string | null) => {
		if (await folders.move(id, parentId)) setMoveFolder(null);
	};

	// 창을 연 순간의 언어로 보낸다. 잠금을 얻은 다음에 창을 닫는다.
	const confirmUnpublish = useCallback(async () => {
		const target = unpublishConfirm;
		if (!target || target.ids.length === 0) return;
		const { locale } = target;
		await runLocked(async () => {
			setUnpublishConfirm(null);
			if (target.bulk) {
				await bulk(target.ids, (id) => client.entries.unpublish({ id, locale }), copy.unpublished);
				return;
			}
			const id = target.ids[0] ?? "";
			await single(() => client.entries.unpublish({ id, locale }).then(() => {}), copy.unpublished);
		});
	}, [bulk, client, copy.unpublished, runLocked, single, unpublishConfirm]);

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
		folders,
		moveEntry,
		moveFolder,
		trashConfirm,
		unpublishConfirm,
		// 창을 연 순간의 폴더에 만든다.
		openCreateFolder: () => folders.openCreate(folderId),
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
			runSingle(() => client.entries.publish({ id: entry.id, locale: selectedLocale }).then(() => {}), copy.published),
		unpublishOne: (entry: Entry) => setUnpublishConfirm({ ids: [entry.id], bulk: false, locale: selectedLocale }),
		duplicateOne: (entry: Entry) =>
			runSingle(() => client.entries.duplicate({ id: entry.id }).then(() => {}), copy.duplicated),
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
			runBulk(ids, (id) => client.entries.publish({ id, locale: selectedLocale }), copy.published),
		bulkUnpublish: (ids: string[]) => {
			if (ids.length > 0) setUnpublishConfirm({ ids, bulk: true, locale: selectedLocale });
		},
		moveEntries,
	};
}
