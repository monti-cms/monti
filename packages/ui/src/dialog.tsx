import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Button } from "@monti-cms/shared-ui";
import type { ReactNode } from "react";

export interface DialogProps {
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	title: ReactNode;
	description?: ReactNode;
	/** 오른쪽 아래에 모이는 버튼들. */
	actions?: ReactNode;
	children?: ReactNode;
}

/** 가운데 뜨는 대화상자. 떠 있는 면이라 깊이 단계 2다. */
export function Dialog({ open, defaultOpen, onOpenChange, title, description, actions, children }: DialogProps) {
	return (
		<BaseDialog.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
			<BaseDialog.Portal>
				<BaseDialog.Backdrop className="monti-backdrop" />
				<BaseDialog.Popup className="monti-dialog" data-monti-level="2">
					<BaseDialog.Title className="monti-dialog-title">{title}</BaseDialog.Title>
					{description ? (
						<BaseDialog.Description className="monti-dialog-description">{description}</BaseDialog.Description>
					) : null}
					{children}
					{actions ? <div className="monti-dialog-actions">{actions}</div> : null}
				</BaseDialog.Popup>
			</BaseDialog.Portal>
		</BaseDialog.Root>
	);
}

export interface ConfirmDialogProps extends Pick<DialogProps, "open" | "onOpenChange" | "title" | "description"> {
	confirmLabel: string;
	cancelLabel?: string;
	/** 지우기처럼 되돌리기 어려운 확인이면 위험 색 버튼이 된다. */
	danger?: boolean;
	onConfirm: () => void;
}

export function ConfirmDialog({
	confirmLabel,
	cancelLabel = "취소",
	danger,
	onConfirm,
	onOpenChange,
	...rest
}: ConfirmDialogProps) {
	return (
		<Dialog
			{...rest}
			onOpenChange={onOpenChange}
			actions={
				<>
					<Button variant="quiet" onClick={() => onOpenChange?.(false)}>
						{cancelLabel}
					</Button>
					<Button variant={danger ? "danger" : "primary"} onClick={onConfirm}>
						{confirmLabel}
					</Button>
				</>
			}
		/>
	);
}
