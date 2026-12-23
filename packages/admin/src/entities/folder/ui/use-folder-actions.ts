import { useCallback, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { runPerEntry } from "../../../shared/lib/run-per-entry.ts";
import type { WriteLock } from "../../../shared/lib/use-write-lock.ts";
import type { MoveRequest } from "../model/mixed-selection.ts";
import type { FolderDialogState } from "./folder-dialogs.tsx";

export interface FolderActionDeps {
	/** 폴더 범위: 컬렉션 이름이거나 `"media"`. */
	scope: string;
	/** 화면의 쓰기 잠금. 폴더 작업도 같은 잠금을 쓴다. */
	lock: WriteLock;
	/** 화면의 결과 알림. 되돌리기 값은 휴지통으로 보낸 id들이다. */
	notify: (message: string, undo?: string[]) => void;
	/** 폴더가 바뀐 뒤 다시 읽을 것들. */
	invalidate: () => Promise<unknown>;
	/** 폴더와 함께 옮기는 항목(글 · 파일). */
	items: {
		/** 항목들을 한 번에 옮긴다. */
		move: (ids: readonly string[], folderId: string | null) => Promise<unknown>;
		/** 항목만 옮겼을 때의 알림. */
		movedMessage: string;
	};
}

/** 폴더 작업 오류 문구. 이름이 겹친 충돌은 공용 충돌 문구 대신 폴더 전용 문구를 쓴다. */
function folderError(m: Messages, error: unknown): string {
	return error instanceof AdminClientError && error.code === "CONFLICT"
		? m.list.folderConflictError
		: errorMessage(m, error);
}

/** 목록과 미디어가 같이 쓰는 폴더 작업: 만들기 · 이름 바꾸기 창, 폴더와 항목 옮기기, 휴지통. */
export function useFolderActions({ scope, lock, notify, invalidate, items }: FolderActionDeps) {
	const client = useAdminClient();
	const m = useMessages();
	const [dialog, setDialog] = useState<FolderDialogState | null>(null);
	const [error, setError] = useState<string | null>(null);

	const openDialog = (next: FolderDialogState | null) => {
		setError(null);
		setDialog(next);
	};

	// 창을 연 순간의 상위 폴더에 만든다. 오류는 창 안에 보인다.
	const submit = useCallback(
		(name: string) =>
			lock.run(async () => {
				if (!dialog) return;
				try {
					if (dialog.mode === "create") await client.folders.create({ scope, name, parent_id: dialog.parentId });
					else await client.folders.update({ id: dialog.folder.id, name });
					await invalidate();
					setDialog(null);
					notify(dialog.mode === "create" ? m.list.folderCreated : m.list.folderRenamed);
				} catch (caught) {
					setError(folderError(m, caught));
				}
			}),
		[client, dialog, invalidate, lock, m, notify, scope],
	);

	/**
	 * 폴더와 항목을 `target`으로 옮긴다. 폴더는 하나씩, 항목은 한 번에 보낸다. 하나라도 옮겼으면 다시 읽기 전에 옮긴 id들을 `onMoved`로
	 * 알리고, 모두 실패하면 이유만 알린다.
	 */
	const move = async (request: MoveRequest, target: string | null, onMoved: (ids: readonly string[]) => void) => {
		const { folderIds, itemIds } = request;
		await lock.run(async () => {
			const byFolder = await runPerEntry(folderIds, (id) => client.folders.update({ id, parent_id: target }));
			// 항목은 요청 하나라 모두 되거나 모두 안 된다.
			const byItems = await runPerEntry(itemIds.length > 0 ? ["items"] : [], () => items.move(itemIds, target));
			const moved = [...byFolder.succeeded, ...(byItems.ok > 0 ? itemIds : [])];
			if (moved.length === 0) {
				notify(folderError(m, byFolder.firstError ?? byItems.firstError));
				return;
			}
			onMoved(moved);
			await invalidate();
			const failed = folderIds.length + itemIds.length - moved.length;
			if (failed > 0) notify(m.list.bulkSummary(moved.length, failed));
			else if (folderIds.length === 0) notify(items.movedMessage);
			else notify(moved.length === 1 ? m.list.folderMoved : m.list.bulk.moved(moved.length));
		});
	};

	/** 폴더를 휴지통으로 보낸다(잠금은 확인창이 이미 얻었다). 보냈으면 `true`. */
	const trash = useCallback(
		async (id: string) => {
			try {
				await client.trash.move({ id });
				await invalidate();
				notify(m.list.folderTrashed, [id]);
				return true;
			} catch (caught) {
				notify(errorMessage(m, caught));
				return false;
			}
		},
		[client, invalidate, m, notify],
	);

	return {
		dialog,
		error,
		openCreate: (parentId: string | null) => openDialog({ mode: "create", parentId }),
		openRename: (folder: Folder) => openDialog({ mode: "rename", folder }),
		closeDialog: () => openDialog(null),
		clearError: () => setError(null),
		submit,
		move,
		trash,
	};
}

export type FolderActions = ReturnType<typeof useFolderActions>;
