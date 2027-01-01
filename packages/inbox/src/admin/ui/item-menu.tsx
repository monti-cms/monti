import {
	Banner,
	ConfirmDialog,
	ContextMenuItem,
	ContextMenuSeparator,
	Icon,
	MenuItem,
	MenuSeparator,
} from "@monti-cms/ui";
import { Archive, ArchiveRestore, ArrowUpRight, ExternalLink, FileMinus2, FilePlus2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { InboxStatus } from "../../types.ts";
import { type InboxListItem, inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf, safeUrl } from "./item-text.ts";
import { useDraftTray } from "./use-draft-tray.ts";

export interface ItemMenuActions {
	onOpen: (id: string) => void;
	/** 초안 바구니에 담거나 뺀다. */
	onToggleTray: (item: InboxListItem) => void;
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
	const kept = useDraftTray().has(item.id);
	const Item = kind === "context" ? ContextMenuItem : MenuItem;
	const Separator = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	const source = safeUrl(item.link?.url);
	return (
		<>
			<Item onClick={() => actions.onOpen(item.id)}>
				<Icon icon={ArrowUpRight} size="sm" />
				{m.open}
			</Item>
			<Item onClick={() => actions.onToggleTray(item)}>
				<Icon icon={kept ? FileMinus2 : FilePlus2} size="sm" />
				{kept ? m.trayRemove : m.trayAdd}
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
	onToggleTray,
	onMutated,
	onError,
}: {
	onOpen: (id: string) => void;
	onToggleTray: (item: InboxListItem) => void;
	/** 단건 보관 · 복원 · 삭제가 성공하면 해당 조각 ID를 알린다. */
	onMutated: (id: string) => void;
	onError: (message: string | undefined) => void;
}) {
	const { api, m } = useInboxUi();
	const tray = useDraftTray();
	const [busy, setBusy] = useState(false);
	const [removing, setRemoving] = useState<InboxListItem | null>(null);
	const [removeError, setRemoveError] = useState<string>();
	const running = useRef(false);

	const run = async (work: () => Promise<void>, onFail: () => void) => {
		if (running.current) return;
		running.current = true;
		setBusy(true);
		try {
			await work();
			await api.invalidate("inbox");
		} catch {
			onFail();
		} finally {
			running.current = false;
			setBusy(false);
		}
	};

	const actions: ItemMenuActions = {
		onOpen,
		onToggleTray,
		onToggleStatus: (item) => {
			const next: InboxStatus = item.status === "inbox" ? "archived" : "inbox";
			onError(undefined);
			void run(
				async () => {
					await inboxOf(api).update({ ids: [item.id], status: next });
					onMutated(item.id);
				},
				() => onError(m.actionError),
			);
		},
		onRemove: (item) => {
			setRemoveError(undefined);
			setRemoving(item);
		},
	};

	const confirmRemove = () => {
		const target = removing;
		if (!target) return;
		setRemoveError(undefined);
		void run(
			async () => {
				await inboxOf(api).delete({ ids: [target.id] });
				tray.remove(target.id);
				onMutated(target.id);
				setRemoving(null);
			},
			() => setRemoveError(m.actionError),
		);
	};

	return {
		actions,
		busy,
		dialog: (
			<ConfirmDialog
				danger
				open={removing !== null}
				onOpenChange={(open) => {
					if (!open && !busy) {
						setRemoving(null);
						setRemoveError(undefined);
					}
				}}
				pending={busy}
				title={m.removeTitle}
				description={m.removeDescription}
				confirmLabel={m.remove}
				cancelLabel={m.cancel}
				onConfirm={confirmRemove}
			>
				<div className="flex flex-col gap-2">
					{removeError ? <Banner tone="error">{removeError}</Banner> : null}
					{removing ? <p className="m-0 break-all text-ink-soft text-type-menu">{nameOf(removing, m)}</p> : null}
				</div>
			</ConfirmDialog>
		),
	};
}
