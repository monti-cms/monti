import { ConfirmDialog } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface TrashConfirmState {
	kind: "entry" | "entries" | "folder";
	ids: string[];
}

export interface UnpublishConfirmState {
	ids: string[];
	bulk: boolean;
	/** 창을 연 순간의 언어. 확인할 때 이 언어로 보낸다. */
	locale: string;
}

export interface UnpublishConfirmDialogProps {
	state: UnpublishConfirmState | null;
	pending?: boolean;
	onClose: () => void;
	onConfirm: () => void;
}

/** 단건·일괄 발행 취소 전 확인 대화상자. */
export function UnpublishConfirmDialog({ state, pending = false, onClose, onConfirm }: UnpublishConfirmDialogProps) {
	const m = useMessages();
	return (
		<ConfirmDialog
			open={state !== null}
			onOpenChange={(open) => {
				if (!open && !pending) onClose();
			}}
			title={m.editor.more.unpublishTitle}
			description={m.editor.more.unpublishNote}
			confirmLabel={m.editor.more.unpublish}
			cancelLabel={m.cancel}
			danger
			onConfirm={onConfirm}
		/>
	);
}
