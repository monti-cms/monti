import { Banner, Button, ConfirmDialog, EmptyState, MontiMotion, PageCanvas } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { ApiKey } from "../../../data/types.ts";
import { keyQueries } from "../../../entities/schema/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import { type ApiKeySortKey, type SortOrder, sortApiKeys, toggleToolsSort } from "../model/tools-model.ts";
import { KeyDialog, type KeyDialogState } from "./key-dialog.tsx";
import { KeysTable } from "./keys-table.tsx";

export interface KeysTabProps {
	dialogState: KeyDialogState;
	onDialogChange: (next: KeyDialogState) => void;
	onNotify: (message: string) => void;
}

/** 도구 화면의 `API 키` 탭 본문. */
export function KeysTab({ dialogState, onDialogChange, onNotify }: KeysTabProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useWriteLock();
	const [toolsView, setToolsView] = usePref("toolsView");
	const [sortState, setSortState] = useState<{ sort: ApiKeySortKey; order: SortOrder }>({
		sort: "created_at",
		order: "desc",
	});
	const [deleteTarget, setDeleteTarget] = useState<ApiKey | null>(null);

	const keysQuery = useQuery(keyQueries.list(client));
	const sorted = useMemo(
		() => sortApiKeys(keysQuery.data ?? [], sortState.sort, sortState.order),
		[keysQuery.data, sortState.order, sortState.sort],
	);

	const invalidateKeys = () => queryClient.invalidateQueries({ queryKey: keyQueries.all });

	const handleCreate = async (input: { service: string; name: string; secret: string }) => {
		await lock.run(async () => {
			await client.keys.create(input);
			await invalidateKeys();
			onDialogChange(null);
			onNotify(m.keys.added);
		});
	};

	const handleUpdate = async (input: { id: string; name: string; secret?: string }) => {
		await lock.run(async () => {
			await client.keys.update(input);
			await invalidateKeys();
			onDialogChange(null);
			onNotify(m.keys.updated);
		});
	};

	const handleCheckStored = (item: ApiKey) => {
		void lock.run(async () => {
			try {
				await client.keys.check({ id: item.id });
				onNotify(m.keys.checkOk);
			} catch (error) {
				if (error instanceof AdminClientError && error.code === "NOT_FOUND") {
					onNotify(m.keys.checkStoredNotFound);
					await invalidateKeys();
				} else if (error instanceof AdminClientError && error.code === "BAD_REQUEST") {
					onNotify(m.keys.checkBadRequest);
				} else {
					onNotify(m.keys.checkError);
				}
			}
		});
	};

	const handleConfirmDelete = () => {
		if (deleteTarget === null) return;
		const target = deleteTarget;
		void lock.run(async () => {
			try {
				await client.keys.delete({ id: target.id });
				setDeleteTarget(null);
				await invalidateKeys();
				onNotify(m.keys.removed);
			} catch (error) {
				setDeleteTarget(null);
				onNotify(errorMessage(m, error));
				await invalidateKeys();
			}
		});
	};

	const renderBody = () => {
		if (keysQuery.isPending) {
			return (
				<output className="flex animate-delayed-reveal items-center justify-center py-20 text-ink-soft text-type-menu">
					{m.list.loading}
				</output>
			);
		}
		if (keysQuery.isError) {
			return (
				<div className="py-6">
					<Banner tone="error">
						<div className="flex items-center justify-between gap-3">
							<span>{m.keys.loadErrorTitle}</span>
							<Button variant="secondary" size="sm" onClick={() => void keysQuery.refetch()}>
								{m.list.retry}
							</Button>
						</div>
					</Banner>
				</div>
			);
		}
		if (sorted.length === 0) {
			return (
				<PageCanvas>
					<div className="flex min-h-60 flex-1 items-center justify-center py-20">
						<EmptyState
							illustration={<MontiMotion state="empty" size="xl" />}
							title={m.keys.empty.title}
							description={m.keys.empty.description}
							action={
								<Button variant="brand" onClick={() => onDialogChange({ kind: "create" })}>
									{m.keys.create}
								</Button>
							}
						/>
					</div>
				</PageCanvas>
			);
		}
		return (
			<KeysTable
				items={sorted}
				sort={sortState.sort}
				order={sortState.order}
				columnWidths={toolsView.keysColumnWidths}
				pending={lock.pending}
				actions={{
					onCheck: handleCheckStored,
					onEdit: (item) => onDialogChange({ kind: "edit", item }),
					onDelete: (item) => setDeleteTarget(item),
				}}
				onSelectSort={(key) => setSortState((prev) => toggleToolsSort(prev, key, "created_at"))}
				onResizeColumns={(widths) => setToolsView({ ...toolsView, keysColumnWidths: widths })}
				onResetColumnWidths={() => setToolsView({ ...toolsView, keysColumnWidths: undefined })}
			/>
		);
	};

	return (
		<>
			{renderBody()}
			<KeyDialog
				state={dialogState}
				pending={lock.pending}
				onClose={() => onDialogChange(null)}
				onCreate={handleCreate}
				onUpdate={handleUpdate}
				onCheck={async (input) => {
					try {
						await client.keys.check(input);
					} catch (error) {
						if ("id" in input && error instanceof AdminClientError && error.code === "NOT_FOUND") {
							await invalidateKeys();
						}
						throw error;
					}
				}}
			/>
			<ConfirmDialog
				open={deleteTarget !== null}
				onOpenChange={(open) => {
					if (!open && !lock.pending) setDeleteTarget(null);
				}}
				title={deleteTarget ? m.keys.removeTitle(deleteTarget.name) : ""}
				description={m.keys.removeNote}
				confirmLabel={m.keys.remove}
				cancelLabel={m.cancel}
				danger
				onConfirm={handleConfirmDelete}
			/>
		</>
	);
}
