import { Banner, Button, ConfirmDialog, EmptyState, MontiMotion } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { ApiKey } from "../../../data/types.ts";
import { keyQueries } from "../../../entities/schema/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { groupKeys, pluginLabel } from "../model/key-groups.ts";
import { KeyDialog, type KeyDialogState } from "./key-dialog.tsx";
import { KeySections } from "./key-sections.tsx";

export interface KeysTabProps {
	/** 떠 있는 관리자 플러그인의 탭들. 플러그인 구역의 제목을 정한다. */
	pluginTabs: readonly { plugin: string; label: string }[];
	onNotify: (message: string) => void;
}

/** 도구 화면의 `API 키` 탭 본문. */
export function KeysTab({ pluginTabs, onNotify }: KeysTabProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useWriteLock();
	const [dialog, setDialog] = useState<KeyDialogState>(null);
	const [deleteTarget, setDeleteTarget] = useState<ApiKey | null>(null);

	const keysQuery = useQuery(keyQueries.list(client));
	const servicesQuery = useQuery(keyQueries.services(client));
	const groups = useMemo(
		() => groupKeys(servicesQuery.data ?? [], keysQuery.data ?? []),
		[keysQuery.data, servicesQuery.data],
	);

	const invalidateKeys = () => queryClient.invalidateQueries({ queryKey: keyQueries.all });

	const handleCreate = async (input: { service: string; name: string; secret: string }) => {
		await lock.run(async () => {
			await client.keys.create(input);
			await invalidateKeys();
			setDialog(null);
			onNotify(m.keys.added);
		});
	};

	const handleUpdate = async (input: { id: string; name: string; secret?: string }) => {
		await lock.run(async () => {
			await client.keys.update(input);
			await invalidateKeys();
			setDialog(null);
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
		if (keysQuery.isError || servicesQuery.isError) {
			return (
				<div className="py-6">
					<Banner tone="error">
						<div className="flex items-center justify-between gap-3">
							<span>{m.keys.loadErrorTitle}</span>
							<Button variant="secondary" size="sm" onClick={() => void invalidateKeys()}>
								{m.list.retry}
							</Button>
						</div>
					</Banner>
				</div>
			);
		}
		if (keysQuery.isPending || servicesQuery.isPending) {
			return (
				<output className="flex animate-delayed-reveal items-center justify-center py-20 text-ink-soft text-type-menu">
					{m.list.loading}
				</output>
			);
		}
		if (groups.plugins.length === 0 && groups.orphans.length === 0) {
			return (
				<div className="flex min-h-60 flex-1 items-center justify-center py-20">
					<EmptyState
						illustration={<MontiMotion state="empty" size="xl" />}
						title={m.keys.empty.title}
						description={m.keys.empty.description}
					/>
				</div>
			);
		}
		return (
			<KeySections
				groups={groups}
				labelOf={(plugin) => pluginLabel(plugin, pluginTabs)}
				pending={lock.pending}
				actions={{
					onCheck: handleCheckStored,
					onEdit: (item) => setDialog({ kind: "edit", item, checkable: !groups.orphans.includes(item) }),
					onDelete: (item) => setDeleteTarget(item),
				}}
				onCreate={(service) => setDialog({ kind: "create", service })}
			/>
		);
	};

	return (
		<>
			{renderBody()}
			<KeyDialog
				state={dialog}
				pending={lock.pending}
				onClose={() => setDialog(null)}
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
