import { ConfirmDialog } from "@monti-cms/ui";
import { useMessages } from "../i18n/i18n.tsx";

/** 저장하지 않은 변경이 있을 때 나가도 되는지 묻는 창. 취소와 Escape는 모두 `false`다. */
export function LeaveDialog({ open, onAnswer }: { open: boolean; onAnswer: (leave: boolean) => void }) {
	const m = useMessages();
	return (
		<ConfirmDialog
			open={open}
			onOpenChange={(next) => {
				if (!next) onAnswer(false);
			}}
			title={m.editor.leaveTitle}
			description={m.editor.leaveNote}
			confirmLabel={m.editor.leaveConfirm}
			cancelLabel={m.cancel}
			danger
			onConfirm={() => onAnswer(true)}
		/>
	);
}
