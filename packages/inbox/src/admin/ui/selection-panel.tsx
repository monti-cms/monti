import { Banner, Button, ConfirmDialog, FloatingPanel } from "@monti-cms/ui";
import { useEffect, useRef, useState } from "react";
import type { InboxStatus } from "../../types.ts";
import { inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { PickList } from "./pick-list.tsx";
import { PromoteFields, type Promotion } from "./promote.tsx";
import type { PickedItems } from "./use-picks.ts";

/** 서버 일괄 작업과 승격의 최대 건수. */
const MAX_PROMOTE = 50;
const MAX_BULK = 100;

/** 고른 조각 모두에 하는 일. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
function useBulkActions({ ids, clear }: PickedItems) {
	const { api } = useInboxUi();
	const [pending, setPending] = useState<"status" | "remove">();
	const [failed, setFailed] = useState(false);
	const running = useRef(false);
	const run = async (kind: "status" | "remove", work: () => Promise<unknown>) => {
		if (running.current) return;
		running.current = true;
		setPending(kind);
		setFailed(false);
		try {
			await work();
			void api.invalidate("inbox");
			clear();
		} catch {
			setFailed(true);
		} finally {
			running.current = false;
			setPending(undefined);
		}
	};
	return {
		pending,
		failed,
		setStatus: (status: InboxStatus) => run("status", () => inboxOf(api).update({ ids: [...ids], status })),
		remove: () => run("remove", () => inboxOf(api).delete({ ids: [...ids] })),
	};
}

/** 고른 조각들의 차례를 정하고, 초안 하나로 합치거나 한꺼번에 정리하는 오른쪽 패널. */
export function SelectionPanel({
	picks,
	promotion,
	status,
	onBusyChange,
}: {
	picks: PickedItems;
	promotion: Promotion;
	status: InboxStatus;
	onBusyChange?: (busy: boolean) => void;
}) {
	const { m } = useInboxUi();
	const bulk = useBulkActions(picks);
	const [asking, setAsking] = useState(false);
	const busy = bulk.pending !== undefined || promotion.pending;
	useEffect(() => {
		onBusyChange?.(bulk.pending !== undefined);
		return () => onBusyChange?.(false);
	}, [bulk.pending, onBusyChange]);
	const overPromote = picks.ids.length > MAX_PROMOTE;
	const overBulk = picks.ids.length > MAX_BULK;
	const limitNotice = overBulk ? m.bulkLimit : overPromote ? m.promoteLimit : undefined;
	const error = bulk.failed ? m.actionError : promotion.error;
	const nextStatus: InboxStatus = status === "inbox" ? "archived" : "inbox";
	return (
		<FloatingPanel
			title={m.pickedCount(picks.ids.length)}
			closeLabel={m.clearPicks}
			onClose={() => {
				if (!busy) picks.clear();
			}}
			footer={
				<div className="flex flex-col gap-2">
					<Button
						variant="primary"
						loading={promotion.pending}
						disabled={busy || !promotion.ready || overPromote}
						onClick={() => void promotion.promote(picks.ids)}
					>
						{m.promote}
					</Button>
					<div className="flex gap-2 *:flex-1">
						<Button
							loading={bulk.pending === "status"}
							disabled={busy || overBulk}
							onClick={() => void bulk.setStatus(nextStatus)}
						>
							{status === "inbox" ? m.archiveAll : m.restoreAll}
						</Button>
						<Button variant="danger" disabled={busy || overBulk} onClick={() => setAsking(true)}>
							{m.removeAll}
						</Button>
					</div>
				</div>
			}
		>
			<div className="flex flex-col gap-5">
				{error ? <Banner tone="error">{error}</Banner> : null}
				{limitNotice ? <Banner tone="info">{limitNotice}</Banner> : null}
				<PickList picks={picks} />
				<PromoteFields {...promotion.target} />
			</div>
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
		</FloatingPanel>
	);
}
