import { useCallback, useRef, useState } from "react";
import type { Folder, MediaDetail } from "../../../data/types.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { dedupeMediaUses } from "../model/media-model.ts";

export interface MediaToastState {
	message: string;
	undoIds?: readonly string[];
}

export interface MediaTrashConfirmState {
	kind: "folder" | "file" | "files";
	ids: string[];
	useCount?: number;
}

export interface UseMediaTrashInput {
	activeFileId?: string;
	toast: MediaToastState | null;
	runGuarded: (task: () => Promise<void>) => Promise<void>;
	invalidateAll: () => Promise<void>;
	showToast: (next: MediaToastState) => void;
	onClearSelection: () => void;
	onCloseDetail: () => void;
	onExitTrashedFolder: (folderId: string) => void;
}

/** 미디어 파일·폴더 휴지통 이동(쓰는 곳 확인 포함)과 되돌리기 훅. */
export function useMediaTrash({
	activeFileId,
	toast,
	runGuarded,
	invalidateAll,
	showToast,
	onClearSelection,
	onCloseDetail,
	onExitTrashedFolder,
}: UseMediaTrashInput) {
	const client = useAdminClient();
	const m = useMessages();
	const [trashConfirm, setTrashConfirm] = useState<MediaTrashConfirmState | null>(null);

	// 비동기 휴지통 완료 시점에 최신 탐색 상태를 비교해 이후 연 파일·폴더를 덮어쓰지 않는다.
	const activeFileRef = useRef(activeFileId);
	activeFileRef.current = activeFileId;
	const closeDetailRef = useRef(onCloseDetail);
	closeDetailRef.current = onCloseDetail;
	const exitFolderRef = useRef(onExitTrashedFolder);
	exitFolderRef.current = onExitTrashedFolder;

	const executeTrashIds = useCallback(
		async (ids: readonly string[], kind: "folder" | "file" | "files") => {
			const movedIds: string[] = [];
			for (const id of ids) {
				try {
					await client.trash.move({ id });
					movedIds.push(id);
				} catch {
					// 단건 실패는 남은 항목 진행 후 요약으로 반영
				}
			}
			if (movedIds.length > 0) {
				if (kind === "folder") exitFolderRef.current(movedIds[0]);
				if (activeFileRef.current && movedIds.includes(activeFileRef.current)) {
					closeDetailRef.current();
				}
				if (kind === "files") onClearSelection();
				await invalidateAll();
				const message =
					kind === "folder"
						? m.list.folderTrashed
						: movedIds.length === 1
							? m.media.removed
							: m.media.filesTrashed(movedIds.length);
				showToast({ message, undoIds: movedIds });
			} else {
				showToast({ message: m.errors.unknown });
			}
		},
		[client, invalidateAll, m, onClearSelection, showToast],
	);

	const requestTrashFile = useCallback(
		async (id: string, knownDetail?: MediaDetail) => {
			await runGuarded(async () => {
				try {
					const detail = knownDetail ?? (await client.media.get({ id }));
					const uniqueCount = dedupeMediaUses(detail.uses).length;
					if (uniqueCount > 0) {
						setTrashConfirm({ kind: "file", ids: [id], useCount: uniqueCount });
						return;
					}
					await executeTrashIds([id], "file");
				} catch {
					showToast({ message: m.errors.unknown });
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
				for (const id of ids) {
					try {
						const detail = await client.media.get({ id });
						totalUses += dedupeMediaUses(detail.uses).length;
					} catch {
						showToast({ message: m.errors.unknown });
						return;
					}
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
		setTrashConfirm(null);
		await runGuarded(async () => {
			await executeTrashIds(current.ids, current.kind);
		});
	}, [executeTrashIds, runGuarded, trashConfirm]);

	const handleUndoTrash = useCallback(async () => {
		const ids = toast?.undoIds;
		if (!ids || ids.length === 0) return;
		await runGuarded(async () => {
			let restored = 0;
			let failed = 0;
			for (const id of ids) {
				try {
					await client.trash.restore({ id });
					restored += 1;
				} catch {
					failed += 1;
				}
			}
			if (restored > 0) await invalidateAll();
			if (restored === 0) {
				showToast({ message: m.errors.unknown });
			} else if (failed > 0) {
				showToast({ message: m.list.bulkSummary(restored, failed) });
			} else {
				showToast({ message: m.list.restored });
			}
		});
	}, [client, invalidateAll, m, runGuarded, showToast, toast]);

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
