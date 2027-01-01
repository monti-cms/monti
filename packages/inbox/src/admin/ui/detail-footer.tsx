import { Button } from "@monti-cms/ui";
import type { InboxStatus } from "../../types.ts";
import { useInboxUi } from "./inbox-context.tsx";

export interface DetailFooterProps {
	status: InboxStatus;
	busy: boolean;
	saving: boolean;
	dirty: boolean;
	onStatus: () => void;
	onRemove: () => void;
	onSave: () => void;
	onPromote: () => void;
}

/** 상세 창의 맨 아래 한 줄: 왼쪽은 정리, 오른쪽은 저장과 초안. */
export function DetailFooter({
	status,
	busy,
	saving,
	dirty,
	onStatus,
	onRemove,
	onSave,
	onPromote,
}: DetailFooterProps) {
	const { m } = useInboxUi();
	return (
		<>
			<div className="flex flex-1 gap-2">
				<Button variant="quiet" size="sm" disabled={busy} onClick={onStatus}>
					{status === "inbox" ? m.archive : m.restore}
				</Button>
				<Button variant="danger" size="sm" disabled={busy} onClick={onRemove}>
					{m.remove}
				</Button>
			</div>
			<Button size="sm" loading={saving} disabled={busy || !dirty} onClick={onSave}>
				{m.save}
			</Button>
			<Button variant="primary" size="sm" disabled={busy} onClick={onPromote}>
				{m.promote}
			</Button>
		</>
	);
}
