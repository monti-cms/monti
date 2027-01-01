import { BulkActionBar, Button, ConfirmDialog } from "@monti-cms/ui";
import { useEffect, useRef, useState } from "react";
import type { InboxStatus } from "../../types.ts";
import { inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import type { Promotion } from "./promote.tsx";
import type { PickedItems } from "./use-picks.ts";

/** 서버 일괄 작업의 최대 건수. */
const MAX_BULK = 100;

/** 고른 조각 모두에 하는 일. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
function useBulkActions({ ids, reset }: PickedItems, onError: (message: string | undefined) => void) {
	const { api, m } = useInboxUi();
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
		remove: () => run("remove", () => inboxOf(api).delete({ ids: [...ids] })),
	};
}

/** 고른 조각들에 한꺼번에 할 일을 모은 하단 떠 있는 막대(`BulkActionBar`). 글 · 미디어 화면과 같은 자리다. */
export function SelectionPanel({
	picks,
	promotion,
	status,
	onOpenPromote,
	onBusyChange,
	onError,
}: {
	picks: PickedItems;
	promotion: Promotion;
	status: InboxStatus;
	onOpenPromote: () => void;
	onBusyChange?: (busy: boolean) => void;
	onError: (message: string | undefined) => void;
}) {
	const { m } = useInboxUi();
	const bulk = useBulkActions(picks, onError);
	const [asking, setAsking] = useState(false);
	const busy = bulk.pending !== undefined || promotion.pending;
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
				<Button variant="quiet" size="sm" disabled={busy || !promotion.ready} onClick={onOpenPromote}>
					{m.promote}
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
			/>
		</>
	);
}
