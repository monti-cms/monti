import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { entryHasPublished } from "../../../entities/entry/model/entry.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { type MoveRequest, moveRequest } from "../../../entities/folder/model/mixed-selection.ts";
import { useFolderActions } from "../../../entities/folder/ui/use-folder-actions.ts";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { trashQueries } from "../../../entities/trash/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { runPerEntry } from "../../../shared/lib/run-per-entry.ts";
import type { NoticeState } from "../../../shared/lib/use-notice.ts";
import type { WriteLock } from "../../../shared/lib/use-write-lock.ts";
import { hasPublishedSelection } from "../model/rows.ts";
import type { TrashConfirmState, UnpublishConfirmState } from "./list-dialogs.tsx";
import type { ListUndo } from "./list-toast.tsx";

/** 목록 화면의 알림. 되돌리기 값은 휴지통으로 보낸 id들과 초안 복귀 안내 여부다. */
type ListNotice = NoticeState<ListUndo>;

export interface UseListActionsInput {
	collection: string;
	folderId: string | null;
	selectedLocale: string;
	/** 컬렉션을 바꿔도 남도록 바깥 `ListPage`가 갖는 잠금과 알림. */
	lock: WriteLock;
	notice: ListNotice;
	onClearSelection: () => void;
	onDeselect: (ids: readonly string[]) => void;
}

/** 목록에서 고른 폴더와 글. */
export interface ListSelection {
	folders: readonly Folder[];
	items: readonly Entry[];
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
	onDeselect,
}: UseListActionsInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const copy = usePublishCopy();
	const { run: runLocked } = lock;
	const { show: showToast } = notice;

	const [moving, setMoving] = useState<MoveRequest | null>(null);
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
	const invalidateTrash = useCallback(
		() => queryClient.invalidateQueries({ queryKey: trashQueries.all }),
		[queryClient],
	);
	const invalidateAll = useCallback(
		() => Promise.all([invalidateFolders(), invalidateEntries(), invalidateTrash()]),
		[invalidateEntries, invalidateFolders, invalidateTrash],
	);
	const notifyFolder = useCallback(
		(message: string, undo?: string[]) => showToast(message, undo ? { ids: undo, toDraft: true } : undefined),
		[showToast],
	);
	const folders = useFolderActions({
		scope: collection,
		lock,
		notify: notifyFolder,
		invalidate: invalidateAll,
		items: {
			move: ([first = "", ...rest], folder_id) =>
				client.entries.update(rest.length === 0 ? { id: first, folder_id } : { ids: [first, ...rest], folder_id }),
			movedMessage: m.list.moved,
		},
	});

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

	/** `withFolders`면 편 수가 아니라 개수로 알린다. `toDraft`면 되돌릴 때 발행 글이 초안으로 돌아감을 알린다. */
	const trashMany = useCallback(
		async (ids: readonly string[], withFolders: boolean, toDraft: boolean) => {
			const { ok, fail, succeeded } = await runPerEntry(ids, (id) => client.trash.move({ id }));
			await (withFolders ? invalidateAll() : Promise.all([invalidateEntries(), invalidateTrash()]));
			onClearSelection();
			const undo = succeeded.length > 0 ? { ids: succeeded, toDraft: withFolders || toDraft } : undefined;
			const done = withFolders ? m.list.bulk.trashed(ok) : m.list.trashed(ok);
			showToast(fail > 0 ? m.list.bulkSummary(ok, fail) : done, undo);
		},
		[client, invalidateAll, invalidateEntries, invalidateTrash, m, onClearSelection, showToast],
	);
	const executeTrashEntries = useCallback(
		async (ids: readonly string[]) => {
			await runLocked(() => trashMany(ids, false, false));
		},
		[runLocked, trashMany],
	);

	// 잠금을 얻은 다음에 창을 닫는다. 잠겨 있으면 창이 열린 채 남는다.
	const confirmTrash = useCallback(async () => {
		const target = trashConfirm;
		if (!target) return;
		await runLocked(async () => {
			setTrashConfirm(null);
			if (target.kind !== "folder") await trashMany(target.ids, target.kind === "mixed", true);
			else if (await folders.trash(target.ids[0] ?? "")) onDeselect(target.ids);
		});
	}, [folders.trash, onDeselect, runLocked, trashConfirm, trashMany]);

	const undoTrash = useCallback(async () => {
		const undo = notice.notice?.undo;
		if (!undo || undo.ids.length === 0) return;
		await runLocked(async () => {
			const { ok, fail } = await runPerEntry(undo.ids, (id) => client.trash.restore({ id }));
			await invalidateAll();
			showToast(fail > 0 ? m.list.bulkSummary(ok, fail) : undo.toDraft ? m.list.restoredAsDraft : m.list.restored);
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

	const move = (request: MoveRequest, targetFolderId: string | null) =>
		folders.move(request, targetFolderId, (ids) => {
			setMoving(null);
			onDeselect(ids);
		});
	const requestTrashFolder = (folder: Folder) => setTrashConfirm({ kind: "folder", ids: [folder.id] });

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

	return {
		pending: lock.pending,
		folders,
		moving,
		trashConfirm,
		unpublishConfirm,
		// 창을 연 순간의 폴더에 만든다.
		openCreateFolder: () => folders.openCreate(folderId),
		openMoveEntry: (entry: Entry) => setMoving(moveRequest([], [entry])),
		openMoveFolder: (folder: Folder) => setMoving(moveRequest([folder], [])),
		openMoveSelection: (picked: ListSelection) => setMoving(moveRequest(picked.folders, picked.items)),
		closeMoveDialog: () => setMoving(null),
		move,
		publishOne: (entry: Entry) =>
			runSingle(() => client.entries.publish({ id: entry.id, locale: selectedLocale }).then(() => {}), copy.published),
		unpublishOne: (entry: Entry) => setUnpublishConfirm({ ids: [entry.id], bulk: false, locale: selectedLocale }),
		duplicateOne: (entry: Entry) =>
			runSingle(() => client.entries.duplicate({ id: entry.id }).then(() => {}), copy.duplicated),
		requestTrashEntry: (entry: Entry) => {
			if (entryHasPublished(entry)) setTrashConfirm({ kind: "entry", ids: [entry.id] });
			else void executeTrashEntries([entry.id]);
		},
		/** 폴더가 있거나 발행된 글이 있으면 먼저 묻는다. */
		requestTrashSelection: ({ folders: pickedFolders, items }: ListSelection) => {
			const ids = [...pickedFolders, ...items].map(({ id }) => id);
			const hasPublished = hasPublishedSelection(items, new Set(ids));
			const [folder] = pickedFolders;
			if (folder && ids.length === 1) requestTrashFolder(folder);
			else if (folder) setTrashConfirm({ kind: "mixed", ids, hasPublished });
			else if (hasPublished) setTrashConfirm({ kind: "entries", ids });
			else void executeTrashEntries(ids);
		},
		requestTrashFolder,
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
	};
}
