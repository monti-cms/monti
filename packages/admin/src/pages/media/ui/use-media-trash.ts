import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Folder, MediaItem } from "../../../data/types.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { runPerEntry } from "../../../shared/lib/run-per-entry.ts";
import type { Notice } from "../../../shared/lib/use-notice.ts";
import { dedupeMediaUses } from "../model/media-model.ts";

export interface MediaTrashConfirmState {
	/** `mixed`는 폴더와 파일을 함께(또는 폴더 여럿을) 보낸다. */
	kind: "folder" | "file" | "files" | "mixed";
	ids: string[];
	/** 파일을 쓰는 곳의 수. */
	useCount?: number;
}

export interface UseMediaTrashInput {
	notice: Notice<readonly string[]> | null;
	runGuarded: (task: () => Promise<void>) => Promise<boolean>;
	invalidateAll: () => Promise<void>;
	showToast: (message: string, undo?: readonly string[]) => void;
	/** 공용 폴더 작업의 휴지통(잠금 없이 실행). 보냈으면 `true`. */
	trashFolder: (id: string) => Promise<boolean>;
	/** 휴지통으로 보낸 것을 선택에서 뺀다. 보내지 못한 것은 골라진 채 남는다. */
	onDeselect: (ids: readonly string[]) => void;
	/** 휴지통으로 보낸 파일들. 열린 파일이 있으면 상세를 닫는다. 폴더를 보낸 뒤 그 안에 있었으면 없는 폴더를 바로잡는 쪽이 최상위로 옮긴다. */
	onFilesTrashed: (ids: readonly string[]) => void;
}

/** 미디어 파일·폴더 휴지통 이동(쓰는 곳 확인 포함)과 되돌리기 훅. */
export function useMediaTrash({
	notice,
	runGuarded,
	invalidateAll,
	showToast,
	trashFolder,
	onDeselect,
	onFilesTrashed,
}: UseMediaTrashInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const [trashConfirm, setTrashConfirm] = useState<MediaTrashConfirmState | null>(null);

	const executeTrashIds = useCallback(
		async (ids: readonly string[]) => {
			const { ok, fail, succeeded, firstError } = await runPerEntry(ids, (id) => client.trash.move({ id }));
			if (ok > 0) {
				onFilesTrashed(succeeded);
				onDeselect(succeeded);
				await invalidateAll();
				const message = fail > 0 ? m.list.bulkSummary(ok, fail) : ok === 1 ? m.media.removed : m.list.bulk.trashed(ok);
				showToast(message, succeeded);
			} else {
				showToast(errorMessage(m, firstError));
			}
		},
		[client, invalidateAll, m, onDeselect, onFilesTrashed, showToast],
	);

	const requestTrashFile = useCallback(
		async (id: string) => {
			await runGuarded(async () => {
				try {
					const detail = await client.media.get({ id });
					const uniqueCount = dedupeMediaUses(detail.uses).length;
					if (uniqueCount > 0) {
						setTrashConfirm({ kind: "file", ids: [id], useCount: uniqueCount });
						return;
					}
					await executeTrashIds([id]);
				} catch (error) {
					showToast(errorMessage(m, error));
				}
			});
		},
		[client, executeTrashIds, m, runGuarded, showToast],
	);

	const requestTrashFolder = useCallback((folder: Folder) => {
		setTrashConfirm({ kind: "folder", ids: [folder.id] });
	}, []);

	/** 폴더가 있거나 쓰는 곳이 있는 파일이 있으면 먼저 묻는다. */
	const requestBulkTrash = useCallback(
		async (folders: readonly Folder[], files: readonly MediaItem[]) => {
			const ids = [...folders, ...files].map(({ id }) => id);
			const [folder] = folders;
			if (folder && ids.length === 1) {
				requestTrashFolder(folder);
				return;
			}
			await runGuarded(async () => {
				try {
					const details = await Promise.all(files.map(({ id }) => client.media.get({ id })));
					const useCount = details.reduce((count, { uses }) => count + dedupeMediaUses(uses).length, 0);
					if (folder) setTrashConfirm({ kind: "mixed", ids, useCount });
					else if (useCount > 0) setTrashConfirm({ kind: "files", ids, useCount });
					else await executeTrashIds(ids);
				} catch (error) {
					showToast(errorMessage(m, error));
				}
			});
		},
		[client, executeTrashIds, m, requestTrashFolder, runGuarded, showToast],
	);

	const confirmTrash = useCallback(async () => {
		if (!trashConfirm) return;
		const current = trashConfirm;
		await runGuarded(async () => {
			setTrashConfirm(null);
			if (current.kind !== "folder") {
				await executeTrashIds(current.ids);
				return;
			}
			if (await trashFolder(current.ids[0] ?? "")) onDeselect(current.ids);
		});
	}, [executeTrashIds, onDeselect, runGuarded, trashConfirm, trashFolder]);

	const handleUndoTrash = useCallback(async () => {
		const ids = notice?.undo;
		if (!ids || ids.length === 0) return;
		await runGuarded(async () => {
			const { ok, fail, firstError } = await runPerEntry(ids, (id) => client.trash.restore({ id }));
			if (ok === 0) {
				showToast(errorMessage(m, firstError));
				return;
			}
			// 휴지통에 있는 동안 남은 상세의 오류를 버린다(폴더와 함께 간 파일 포함): 되돌린 뒤 첫 클릭에 상세가 열린다.
			queryClient.removeQueries({ queryKey: mediaQueries.details, type: "inactive" });
			await invalidateAll();
			showToast(fail > 0 ? m.list.bulkSummary(ok, fail) : m.list.restored);
		});
	}, [client, invalidateAll, m, notice, queryClient, runGuarded, showToast]);

	return {
		trashConfirm,
		closeTrashConfirm: () => setTrashConfirm(null),
		requestTrashFile,
		requestBulkTrash,
		requestTrashFolder,
		confirmTrash,
		handleUndoTrash,
	};
}
