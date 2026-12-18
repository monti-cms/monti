import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import type { Folder } from "../../../data/types.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Notice } from "../../../shared/lib/use-notice.ts";
import { dedupeMediaUses } from "../model/media-model.ts";

export interface MediaTrashConfirmState {
	kind: "folder" | "file" | "files";
	ids: string[];
	useCount?: number;
}

export interface UseMediaTrashInput {
	activeFileId?: string;
	notice: Notice<readonly string[]> | null;
	runGuarded: (task: () => Promise<void>) => Promise<boolean>;
	invalidateAll: () => Promise<void>;
	showToast: (message: string, undo?: readonly string[]) => void;
	/** 공용 폴더 작업의 휴지통(잠금 없이 실행). 보냈으면 `true`. */
	trashFolder: (id: string) => Promise<boolean>;
	onSetSelectedIds: (ids: readonly string[]) => void;
	onCloseDetailAfterTrash: () => void;
	onExitTrashedFolder: (folderId: string) => void;
}

/** 미디어 파일·폴더 휴지통 이동(쓰는 곳 확인 포함)과 되돌리기 훅. */
export function useMediaTrash({
	activeFileId,
	notice,
	runGuarded,
	invalidateAll,
	showToast,
	trashFolder,
	onSetSelectedIds,
	onCloseDetailAfterTrash,
	onExitTrashedFolder,
}: UseMediaTrashInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const [trashConfirm, setTrashConfirm] = useState<MediaTrashConfirmState | null>(null);

	// 비동기 휴지통 완료 시점에 최신 탐색 상태를 비교해 이후 연 파일·폴더를 덮어쓰지 않는다.
	const activeFileRef = useRef(activeFileId);
	activeFileRef.current = activeFileId;
	const closeDetailRef = useRef(onCloseDetailAfterTrash);
	closeDetailRef.current = onCloseDetailAfterTrash;
	const exitFolderRef = useRef(onExitTrashedFolder);
	exitFolderRef.current = onExitTrashedFolder;

	const executeTrashIds = useCallback(
		async (ids: readonly string[], kind: "file" | "files") => {
			const movedIds: string[] = [];
			const failedIds: string[] = [];
			let firstError: unknown;
			for (const id of ids) {
				try {
					await client.trash.move({ id });
					movedIds.push(id);
				} catch (error) {
					if (failedIds.length === 0) firstError = error;
					failedIds.push(id);
				}
			}
			if (movedIds.length > 0) {
				if (activeFileRef.current && movedIds.includes(activeFileRef.current)) {
					closeDetailRef.current();
				}
				if (kind === "files") onSetSelectedIds(failedIds);
				// 휴지통의 파일은 상세 캐시를 남기지 않는다: 되돌린 뒤 첫 클릭에 옛 오류가 아니라 상세가 열린다.
				for (const id of movedIds) queryClient.removeQueries({ queryKey: mediaQueries.detail(client, id).queryKey });
				await invalidateAll();
				const message =
					failedIds.length > 0
						? m.list.bulkSummary(movedIds.length, failedIds.length)
						: movedIds.length === 1
							? m.media.removed
							: m.media.filesTrashed(movedIds.length);
				showToast(message, movedIds);
			} else {
				showToast(errorMessage(m, firstError));
			}
		},
		[client, invalidateAll, m, onSetSelectedIds, queryClient, showToast],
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
					await executeTrashIds([id], "file");
				} catch (error) {
					showToast(errorMessage(m, error));
				}
			});
		},
		[client, executeTrashIds, m, runGuarded, showToast],
	);

	const requestBulkTrash = useCallback(
		async (ids: readonly string[]) => {
			if (ids.length === 0) return;
			await runGuarded(async () => {
				let totalUses = 0;
				try {
					const details = await Promise.all(ids.map((id) => client.media.get({ id })));
					for (const detail of details) {
						totalUses += dedupeMediaUses(detail.uses).length;
					}
				} catch (error) {
					showToast(errorMessage(m, error));
					return;
				}
				if (totalUses > 0) {
					setTrashConfirm({ kind: "files", ids: [...ids], useCount: totalUses });
					return;
				}
				await executeTrashIds(ids, "files");
			});
		},
		[client, executeTrashIds, m, runGuarded, showToast],
	);

	const requestTrashFolder = useCallback((folder: Folder) => {
		setTrashConfirm({ kind: "folder", ids: [folder.id] });
	}, []);

	const confirmTrash = useCallback(async () => {
		if (!trashConfirm) return;
		const current = trashConfirm;
		await runGuarded(async () => {
			setTrashConfirm(null);
			if (current.kind !== "folder") {
				await executeTrashIds(current.ids, current.kind);
				return;
			}
			const id = current.ids[0] ?? "";
			if (await trashFolder(id)) exitFolderRef.current(id);
		});
	}, [executeTrashIds, runGuarded, trashConfirm, trashFolder]);

	const handleUndoTrash = useCallback(async () => {
		const ids = notice?.undo;
		if (!ids || ids.length === 0) return;
		await runGuarded(async () => {
			let restored = 0;
			let failed = 0;
			let firstError: unknown;
			for (const id of ids) {
				try {
					await client.trash.restore({ id });
					restored += 1;
				} catch (error) {
					if (failed === 0) firstError = error;
					failed += 1;
				}
			}
			if (restored > 0) await invalidateAll();
			if (restored === 0) {
				showToast(errorMessage(m, firstError));
			} else if (failed > 0) {
				showToast(m.list.bulkSummary(restored, failed));
			} else {
				showToast(m.list.restored);
			}
		});
	}, [client, invalidateAll, m, notice, runGuarded, showToast]);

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
