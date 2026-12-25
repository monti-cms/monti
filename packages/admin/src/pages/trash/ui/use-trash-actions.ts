import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { TrashItem } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { trashQueries } from "../../../entities/trash/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { runPerEntry } from "../../../shared/lib/run-per-entry.ts";
import { useNotice } from "../../../shared/lib/use-notice.ts";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { mayRestoreEntries, orderForRestore } from "../model/trash-model.ts";

export type TrashConfirmState =
	| { kind: "single"; item: TrashItem }
	| { kind: "bulk"; items: readonly TrashItem[] }
	| { kind: "empty" };

export interface UseTrashActionsInput {
	onDeselect: (ids: readonly string[]) => void;
	onClearSelection: () => void;
}

/** 휴지통 쓰기 작업(단건·일괄 복원, 단건·일괄 영구 삭제, 비우기)과 캐시 무효화 · 중복 클릭 차단. */
export function useTrashActions({ onDeselect, onClearSelection }: UseTrashActionsInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const writeLock = useWriteLock();
	const notice = useNotice<void>({ plainMs: 4000, undoMs: 4000 });
	const [confirm, setConfirm] = useState<TrashConfirmState | null>(null);

	const invalidateTrash = useCallback(
		() => queryClient.invalidateQueries({ queryKey: trashQueries.all }),
		[queryClient],
	);

	const invalidateAfterRestore = useCallback(async () => {
		// 휴지통에 있던 동안 쌓인 비활성 파일 상세 오류 캐시를 비워 복원 뒤 첫 클릭에 상세가 바로 열리게 한다.
		queryClient.removeQueries({ queryKey: mediaQueries.details, type: "inactive" });
		await Promise.all([
			invalidateTrash(),
			queryClient.invalidateQueries({ queryKey: entryQueries.all }),
			queryClient.invalidateQueries({ queryKey: folderQueries.all }),
			queryClient.invalidateQueries({ queryKey: mediaQueries.all }),
		]);
	}, [invalidateTrash, queryClient]);

	const invalidateAfterDelete = useCallback(
		() =>
			Promise.all([
				invalidateTrash(),
				queryClient.invalidateQueries({ queryKey: entryQueries.all }),
				queryClient.invalidateQueries({ queryKey: mediaQueries.all }),
			]),
		[invalidateTrash, queryClient],
	);

	const restoreItems = useCallback(
		async (items: readonly TrashItem[]) => {
			if (items.length === 0) return;
			const ordered = orderForRestore(items);
			const byId = new Map(ordered.map((item) => [item.id, item]));
			await writeLock.run(async () => {
				const { ok, fail, succeeded, firstError } = await runPerEntry(
					ordered.map((item) => item.id),
					(id) => client.trash.restore({ id }),
				);
				if (ok === 0) {
					await invalidateTrash();
					notice.show(errorMessage(m, firstError));
					return;
				}
				onDeselect(succeeded);
				await invalidateAfterRestore();
				if (fail > 0) {
					notice.show(m.list.bulkSummary(ok, fail));
					return;
				}
				const first = byId.get(succeeded[0] ?? "");
				const hasEntryOrFolder = succeeded.some((id) => {
					const restored = byId.get(id);
					return restored !== undefined && mayRestoreEntries(restored);
				});
				if (ok === 1 && first?.kind === "entry") notice.show(m.trash.restoredEntry);
				else if (ok === 1 && first?.kind === "folder" && first.scope !== "media") notice.show(m.trash.restoredFolder);
				else notice.show(hasEntryOrFolder ? m.trash.restoredWithEntries(ok) : m.trash.restored(ok));
			});
		},
		[client, invalidateAfterRestore, invalidateTrash, m, notice, onDeselect, writeLock],
	);

	const confirmDelete = useCallback(async () => {
		const target = confirm;
		if (!target) return;
		await writeLock.run(async () => {
			setConfirm(null);
			try {
				if (target.kind === "single") {
					await client.trash.delete({ id: target.item.id });
					onDeselect([target.item.id]);
					await invalidateAfterDelete();
					notice.show(m.trash.removed(1));
					return;
				}
				if (target.kind === "bulk") {
					const ids = target.items.map((item) => item.id);
					await client.trash.delete({ ids });
					onDeselect(ids);
					await invalidateAfterDelete();
					notice.show(m.trash.removed(ids.length));
					return;
				}
				await client.trash.delete({ all: true });
				onClearSelection();
				await invalidateAfterDelete();
				notice.show(m.trash.emptied);
			} catch (error) {
				await invalidateTrash();
				if (target.kind === "bulk" && error instanceof AdminClientError && error.code === "NOT_FOUND") {
					notice.show(m.trash.deleteMissingError);
				} else {
					notice.show(errorMessage(m, error));
				}
			}
		});
	}, [client, confirm, invalidateAfterDelete, invalidateTrash, m, notice, onClearSelection, onDeselect, writeLock]);

	return {
		pending: writeLock.pending,
		notice: notice.notice,
		confirm,
		closeConfirm: () => setConfirm(null),
		restoreOne: (item: TrashItem) => void restoreItems([item]),
		restoreMany: (items: readonly TrashItem[]) => void restoreItems(items),
		requestDeleteOne: (item: TrashItem) => setConfirm({ kind: "single", item }),
		requestDeleteMany: (items: readonly TrashItem[]) => setConfirm({ kind: "bulk", items }),
		requestEmpty: () => setConfirm({ kind: "empty" }),
		confirmDelete: () => void confirmDelete(),
	};
}
