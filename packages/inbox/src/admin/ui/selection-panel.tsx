import { BulkActionBar, Button, ConfirmDialog, Icon } from "@monti-cms/ui";
import { BookmarkPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { InboxStatus } from "../../types.ts";
import { inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf } from "./item-text.ts";
import type { PickedItems } from "./use-picks.ts";
import { useRemoveItems } from "./use-remove-items.ts";

/** 서버 일괄 작업의 최대 건수 및 삭제 확인 창에 보여 줄 대상 이름 최대 개수. */
const MAX_BULK = 100;
const SHOWN_TARGETS = 5;

/** 고른 조각 모두에 하는 일. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
function useBulkActions({ ids, reset }: PickedItems, onError: (message: string | undefined) => void) {
	const { api, m } = useInboxUi();
	const removeItems = useRemoveItems();
	const [pending, setPending] = useState<"status" | "remove">();
	const running = useRef(false);
	const run = async (kind: "status" | "remove", work: () => Promise<unknown>) => {
		if (running.current) return;
		running.current = true;
		setPending(kind);
		onError(undefined);
		try {
			await work();
			void api.invalidate("inbox");
			reset();
		} catch {
			onError(m.actionError);
		} finally {
			running.current = false;
			setPending(undefined);
		}
	};
	return {
		pending,
		setStatus: (status: InboxStatus) => run("status", () => inboxOf(api).update({ ids: [...ids], status })),
		remove: () => run("remove", () => removeItems({ ids: [...ids] })),
	};
}

/** 고른 조각들에 한꺼번에 할 일을 모은 하단 떠 있는 막대(`BulkActionBar`). 글 · 미디어 화면과 같은 자리다. */
export function SelectionPanel({
	picks,
	status,
	externalBusy = false,
	onAddToTray,
	onBusyChange,
	onError,
}: {
	picks: PickedItems;
	status: InboxStatus;
	/** 단건 우클릭 작업 등 외부에서 진행 중인 요청이 있으면 일괄 작업도 잠근다. */
	externalBusy?: boolean;
	/** 고른 조각들을 초안 바구니에 담는다. */
	onAddToTray: () => void;
	onBusyChange?: (busy: boolean) => void;
	onError: (message: string | undefined) => void;
}) {
	const { m } = useInboxUi();
	const bulk = useBulkActions(picks, onError);
	const [asking, setAsking] = useState(false);
	const busy = bulk.pending !== undefined || externalBusy;
	useEffect(() => {
		onBusyChange?.(bulk.pending !== undefined);
		return () => onBusyChange?.(false);
	}, [bulk.pending, onBusyChange]);
	const overBulk = picks.ids.length > MAX_BULK;
	const nextStatus: InboxStatus = status === "inbox" ? "archived" : "inbox";
	return (
		<>
			<BulkActionBar
				count={picks.ids.length}
				selectedLabel={m.pickedCount(picks.ids.length)}
				label={m.bulkActions}
				clearLabel={m.clearPicks}
				onClear={picks.clear}
			>
				<Button variant="quiet" size="sm" disabled={busy} onClick={onAddToTray}>
					<Icon icon={BookmarkPlus} size="sm" />
					{m.trayAdd}
				</Button>
				<Button
					variant="quiet"
					size="sm"
					loading={bulk.pending === "status"}
					disabled={busy || overBulk}
					onClick={() => void bulk.setStatus(nextStatus)}
				>
					{status === "inbox" ? m.archiveAll : m.restoreAll}
				</Button>
				<Button variant="danger" size="sm" disabled={busy || overBulk} onClick={() => setAsking(true)}>
					{m.removeAll}
				</Button>
			</BulkActionBar>
			<ConfirmDialog
				danger
				open={asking}
				onOpenChange={setAsking}
				pending={bulk.pending === "remove"}
				title={m.removeAllTitle(picks.ids.length)}
				description={m.removeDescription}
				confirmLabel={m.remove}
				cancelLabel={m.cancel}
				onConfirm={() => void bulk.remove().then(() => setAsking(false))}
			>
				{picks.items.length > 0 ? (
					<ul className="m-0 flex list-none flex-col gap-1 p-0 text-ink-soft text-type-menu">
						{picks.items.slice(0, SHOWN_TARGETS).map((item) => (
							<li key={item.id} className="truncate">
								{nameOf(item, m)}
							</li>
						))}
						{picks.items.length > SHOWN_TARGETS ? <li>{m.moreCount(picks.items.length - SHOWN_TARGETS)}</li> : null}
					</ul>
				) : null}
			</ConfirmDialog>
		</>
	);
}
