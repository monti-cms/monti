import { ConfirmDialog, ContextMenuItem, ContextMenuSeparator, Icon, MenuItem, MenuSeparator } from "@monti-cms/ui";
import { Archive, ArchiveRestore, ArrowUpRight, ExternalLink, FilePlus2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { InboxStatus } from "../../types.ts";
import { type InboxListItem, inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf, safeUrl } from "./item-text.ts";

export interface ItemMenuActions {
	onOpen: (id: string) => void;
	onPromote: (item: InboxListItem) => void;
	onToggleStatus: (item: InboxListItem) => void;
	onRemove: (item: InboxListItem) => void;
}

/** 조각 카드 · 리스트 행 공용 메뉴 항목(`ContextMenu` · `Menu`). */
export function ItemMenuItems({
	item,
	kind,
	actions,
}: {
	item: InboxListItem;
	kind: "menu" | "context";
	actions: ItemMenuActions;
}) {
	const { m } = useInboxUi();
	const Item = kind === "context" ? ContextMenuItem : MenuItem;
	const Separator = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	const source = safeUrl(item.link?.url);
	return (
		<>
			<Item onClick={() => actions.onOpen(item.id)}>
				<Icon icon={ArrowUpRight} size="sm" />
				{m.open}
			</Item>
			<Item onClick={() => actions.onPromote(item)}>
				<Icon icon={FilePlus2} size="sm" />
				{m.promote}
			</Item>
			{source ? (
				<Item onClick={() => window.open(source, "_blank", "noopener,noreferrer")}>
					<Icon icon={ExternalLink} size="sm" />
					{m.openSource}
				</Item>
			) : null}
			<Item onClick={() => actions.onToggleStatus(item)}>
				<Icon icon={item.status === "inbox" ? Archive : ArchiveRestore} size="sm" />
				{item.status === "inbox" ? m.archive : m.restore}
			</Item>
			<Separator />
			<Item danger onClick={() => actions.onRemove(item)}>
				<Icon icon={Trash2} size="sm" />
				{m.remove}
			</Item>
		</>
	);
}

/** 카드 · 행 우클릭 메뉴에서 바로 실행하는 단건 보관/복원 · 삭제 상태. */
export function useItemContextActions({
	onOpen,
	onPromote,
	onRemoved,
	onError,
}: {
	onOpen: (id: string) => void;
	onPromote: (item: InboxListItem) => void;
	onRemoved: (id: string) => void;
	onError: (message: string | undefined) => void;
}) {
	const { api, m } = useInboxUi();
	const [busy, setBusy] = useState(false);
	const [removing, setRemoving] = useState<InboxListItem | null>(null);
	const running = useRef(false);

	const run = async (work: () => Promise<void>) => {
		if (running.current) return;
		running.current = true;
		setBusy(true);
		onError(undefined);
		try {
			await work();
			await api.invalidate("inbox");
		} catch {
			onError(m.actionError);
		} finally {
			running.current = false;
			setBusy(false);
		}
	};

	const actions: ItemMenuActions = {
		onOpen,
		onPromote,
		onToggleStatus: (item) => {
			const next: InboxStatus = item.status === "inbox" ? "archived" : "inbox";
			void run(async () => {
				await inboxOf(api).update({ ids: [item.id], status: next });
			});
		},
		onRemove: (item) => setRemoving(item),
	};

	const confirmRemove = () => {
		const target = removing;
		if (!target) return;
		void run(async () => {
			await inboxOf(api).delete({ ids: [target.id] });
			onRemoved(target.id);
			setRemoving(null);
		});
	};

	return {
		actions,
		busy,
		dialog: (
			<ConfirmDialog
				danger
				open={removing !== null}
				onOpenChange={(open) => {
					if (!open && !busy) setRemoving(null);
				}}
				pending={busy}
				title={m.removeTitle}
				description={removing ? `${nameOf(removing, m)} · ${m.removeDescription}` : m.removeDescription}
				confirmLabel={m.remove}
				cancelLabel={m.cancel}
				onConfirm={confirmRemove}
			/>
		),
	};
}
