import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type { ReactNode } from "react";
import { Button } from "../foundation.ts";
import { useSheetOverlay } from "../lib/sheet-overlay.tsx";

// shadcn/ui(base-nova) dialog · alert-dialog를 한 부품씩으로 묶었다. 떠 있는 판(popover) · block 모서리 · shadow-float.

const OVERLAY =
	"fixed inset-0 isolate z-50 bg-overlay duration-100 ease-out data-closed:animate-out data-open:animate-in data-closed:fade-out-0 data-open:fade-in-0 motion-reduce:animate-none";

const CONTENT =
	"fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-hidden rounded-block sm:max-w-96 bg-popover p-5 font-sans text-ink shadow-float outline-none duration-100 ease-out data-closed:animate-out data-open:animate-in data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 motion-reduce:animate-none";

const HEADER = "flex flex-col gap-1.5";
const TITLE = "text-type-heading";
const DESCRIPTION = "text-ink-soft text-type-menu";
const FOOTER = "flex justify-end gap-2 pt-1";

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

/** 가운데 뜨는 대화상자. Escape나 바깥 클릭으로 닫힌다. */
export function Dialog({ open, defaultOpen, onOpenChange, title, description, actions, children }: DialogProps) {
	const sheet = useSheetOverlay();
	return (
		<DialogPrimitive.Root
			data-slot="dialog"
			open={open}
			defaultOpen={defaultOpen}
			onOpenChange={(next) => onOpenChange?.(next)}
		>
			<DialogPrimitive.Portal data-slot="dialog-portal" container={sheet?.container}>
				<DialogPrimitive.Backdrop data-slot="dialog-overlay" className={OVERLAY} />
				<DialogPrimitive.Popup data-slot="dialog-content" data-monti-surface="popover" className={CONTENT}>
					<div data-slot="dialog-header" className={HEADER}>
						<DialogPrimitive.Title data-slot="dialog-title" className={TITLE}>
							{title}
						</DialogPrimitive.Title>
						{description ? (
							<DialogPrimitive.Description data-slot="dialog-description" className={DESCRIPTION}>
								{description}
							</DialogPrimitive.Description>
						) : null}
					</div>
					{children ? (
						<div data-slot="dialog-body" className="-m-1 min-h-0 flex-1 overflow-y-auto p-1">
							{children}
						</div>
					) : null}
					{actions ? (
						<div data-slot="dialog-footer" className={FOOTER}>
							{actions}
						</div>
					) : null}
				</DialogPrimitive.Popup>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	);
}

export interface ConfirmDialogProps extends Pick<DialogProps, "open" | "onOpenChange" | "title" | "description"> {
	confirmLabel: string;
	cancelLabel?: string;
	/** 지우기처럼 되돌리기 어려운 확인이면 위험 색 버튼이 된다. */
	danger?: boolean;
	onConfirm: () => void;
}

/** 할 일을 한 번 더 묻는 확인 창. 바깥을 눌러도 닫히지 않고, 취소나 확인으로만 끝난다. */
export function ConfirmDialog({
	open,
	onOpenChange,
	title,
	description,
	confirmLabel,
	cancelLabel = "취소",
	danger,
	onConfirm,
}: ConfirmDialogProps) {
	const sheet = useSheetOverlay();
	return (
		<AlertDialogPrimitive.Root data-slot="alert-dialog" open={open} onOpenChange={(next) => onOpenChange?.(next)}>
			<AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" container={sheet?.container}>
				<AlertDialogPrimitive.Backdrop data-slot="alert-dialog-overlay" className={OVERLAY} />
				<AlertDialogPrimitive.Popup data-slot="alert-dialog-content" data-monti-surface="popover" className={CONTENT}>
					<div data-slot="alert-dialog-header" className={HEADER}>
						<AlertDialogPrimitive.Title data-slot="alert-dialog-title" className={TITLE}>
							{title}
						</AlertDialogPrimitive.Title>
						{description ? (
							<AlertDialogPrimitive.Description data-slot="alert-dialog-description" className={DESCRIPTION}>
								{description}
							</AlertDialogPrimitive.Description>
						) : null}
					</div>
					<div data-slot="alert-dialog-footer" className={FOOTER}>
						<AlertDialogPrimitive.Close data-slot="alert-dialog-cancel" render={<Button variant="quiet" />}>
							{cancelLabel}
						</AlertDialogPrimitive.Close>
						<Button data-slot="alert-dialog-action" variant={danger ? "danger" : "primary"} onClick={onConfirm}>
							{confirmLabel}
						</Button>
					</div>
				</AlertDialogPrimitive.Popup>
			</AlertDialogPrimitive.Portal>
		</AlertDialogPrimitive.Root>
	);
}
