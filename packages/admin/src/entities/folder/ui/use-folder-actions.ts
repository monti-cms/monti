import { useCallback, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import type { WriteLock } from "../../../shared/lib/use-write-lock.ts";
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
}

/** 폴더 작업 오류 문구. 이름이 겹친 충돌은 공용 충돌 문구 대신 폴더 전용 문구를 쓴다. */
function folderError(m: Messages, error: unknown): string {
	return error instanceof AdminClientError && error.code === "CONFLICT"
		? m.list.folderConflictError
		: errorMessage(m, error);
}

/** 목록과 미디어가 같이 쓰는 폴더 작업: 만들기 · 이름 바꾸기 창, 옮기기, 휴지통. */
export function useFolderActions({ scope, lock, notify, invalidate }: FolderActionDeps) {
	const client = useAdminClient();
	const m = useMessages();
	// 방금 만들거나 이름을 바꾼 폴더: 폴더가 접혀 있어도 보이게 한다.
	const [keepId, setKeepId] = useState<string | null>(null);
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
					const saved =
						dialog.mode === "create"
							? await client.folders.create({ scope, name, parent_id: dialog.parentId })
							: await client.folders.update({ id: dialog.folder.id, name });
					setKeepId(saved.id);
					await invalidate();
					setDialog(null);
					notify(dialog.mode === "create" ? m.list.folderCreated : m.list.folderRenamed);
				} catch (caught) {
					setError(folderError(m, caught));
				}
			}),
		[client, dialog, invalidate, lock, m, notify, scope],
	);

	/** 폴더를 다른 상위 폴더로 옮긴다. 옮겼으면 `true`. 실패하면 알림으로 이유를 보인다. */
	const move = useCallback(
		async (id: string, parentId: string | null) => {
			if (id === parentId) return false;
			let moved = false;
			await lock.run(async () => {
				try {
					await client.folders.update({ id, parent_id: parentId });
					moved = true;
					await invalidate();
					notify(m.list.folderMoved);
				} catch (caught) {
					notify(folderError(m, caught));
				}
			});
			return moved;
		},
		[client, invalidate, lock, m, notify],
	);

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
		keepId,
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
