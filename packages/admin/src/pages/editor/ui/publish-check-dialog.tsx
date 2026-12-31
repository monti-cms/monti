import { ConfirmDialog } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { MarkDiagnostic } from "../model/body-diagnostics.ts";

export interface PublishCheckDialogProps {
	open: boolean;
	warnings: readonly MarkDiagnostic[];
	onConfirm: () => void;
	onBack: () => void;
}

/** 본문에 경고가 남은 채 발행하려 할 때의 확인 창. 같은 이름의 경고는 수로 묶는다. */
export function PublishCheckDialog({ open, warnings, onConfirm, onBack }: PublishCheckDialogProps) {
	const m = useMessages().editor.publishCheck;
	const labels = [...new Set(warnings.map(({ label }) => label))];
	const counts = labels.map((label) => m.count(label, warnings.filter((each) => each.label === label).length));
	return (
		<ConfirmDialog
			open={open}
			onOpenChange={(next) => {
				if (!next) onBack();
			}}
			title={m.title}
			description={counts.join(" · ")}
			confirmLabel={m.confirm}
			cancelLabel={m.back}
			onConfirm={onConfirm}
		/>
	);
}
