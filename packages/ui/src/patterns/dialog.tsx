import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";
import { useOverlayHost } from "../lib/overlay-host.tsx";
import { cn } from "../lib/utils.ts";

// shadcn/ui(base-nova) dialog · alert-dialog를 한 부품씩으로 묶었다. 떠 있는 판(popover) · block 모서리 · shadow-float.

const OVERLAY =
	"fixed inset-0 isolate bg-overlay duration-100 ease-out data-closed:animate-out data-open:animate-in data-closed:fade-out-0 data-open:fade-in-0 motion-reduce:animate-none";

const CONTENT =
	"fixed top-1/2 left-1/2 flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-hidden rounded-block sm:max-w-96 bg-popover p-5 font-sans text-ink shadow-float outline-none duration-100 ease-out data-closed:animate-out data-open:animate-in data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 motion-reduce:animate-none";

const HEADER = "flex flex-col gap-1.5";
const HEADER_ROW = "flex min-h-8 items-center justify-between gap-3";
const HEADER_END = "flex flex-none items-center gap-2";
const TITLE = "min-w-0 flex-1 truncate text-type-heading";
const DESCRIPTION = "text-ink-soft text-type-menu";
const FOOTER = "flex justify-end gap-2 pt-1";

/** 넓은 대화상자: 높이를 592px(미디어 격자 두 줄 반)로 고정해 찾은 개수가 달라져도 창이 출렁이지 않는다. 내용은 버튼 줄 위 선까지 스크롤된다. */
const WIDE_CONTENT = "h-148 max-h-[calc(100%-2rem)] sm:max-w-[min(54rem,calc(100%-2rem))]";
/** 넓은 대화상자의 버튼 줄: 판 가장자리까지 닿는 49px 띠(선 1 + 위아래 10 + 28px 버튼). 버튼은 `size="sm"`으로 준다. */
const WIDE_FOOTER = "-mx-5 -mb-5 border-line border-t dark:border-line-soft px-3 py-2.5";

export interface DialogProps {
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 너비. 기본 `"md"`(384px), `"lg"`(864px, 높이 고정)는 미디어 고르기처럼 격자를 담는 자리. */
	size?: "md" | "lg";
	title: ReactNode;
	description?: ReactNode;
	/** 닫기 버튼의 접근성 이름(`닫기`). */
	closeLabel?: string;
	/** 제목 줄 오른쪽 끝(닫기 버튼 왼쪽)에 나란히 서는 도구(검색창 · 올리기 등). */
	headerActions?: ReactNode;
	/** 오른쪽 아래에 모이는 버튼들. */
	actions?: ReactNode;
	children?: ReactNode;
}

/** 가운데 뜨는 대화상자. 닫기 버튼 · Escape · 바깥 클릭으로 닫힌다. */
export function Dialog({
	open,
	defaultOpen,
	onOpenChange,
	size = "md",
	title,
	description,
	closeLabel = "닫기",
	headerActions,
	actions,
	children,
}: DialogProps) {
	const host = useOverlayHost();
	const wide = size === "lg";
	return (
		<DialogPrimitive.Root
			data-slot="dialog"
			open={open}
			defaultOpen={defaultOpen}
			modal={host.open ? false : undefined}
			onOpenChange={(next) => onOpenChange?.(next)}
		>
			<DialogPrimitive.Portal data-slot="dialog-portal" container={host.container}>
				<DialogPrimitive.Backdrop data-slot="dialog-overlay" forceRender={host.open} className={OVERLAY} />
				<DialogPrimitive.Popup
					data-slot="dialog-content"
					data-size={size}
					data-monti-surface="popover"
					className={cn(CONTENT, wide && WIDE_CONTENT)}
				>
					<div data-slot="dialog-header" className={HEADER}>
						<div className={HEADER_ROW}>
							<DialogPrimitive.Title data-slot="dialog-title" className={TITLE}>
								{title}
							</DialogPrimitive.Title>
							<div className={HEADER_END}>
								{headerActions}
								<DialogPrimitive.Close
									data-slot="dialog-close"
									render={<Button variant="quiet" size="sm" iconOnly aria-label={closeLabel} />}
								>
									<Icon icon={X} />
								</DialogPrimitive.Close>
							</div>
						</div>
						{description ? (
							<DialogPrimitive.Description data-slot="dialog-description" className={DESCRIPTION}>
								{description}
							</DialogPrimitive.Description>
						) : null}
					</div>
					{children ? (
						<div
							data-slot="dialog-body"
							className={cn("-m-1 min-h-0 flex-1 overflow-y-auto p-1", wide && actions && "-mb-4 pb-4")}
						>
							{children}
						</div>
					) : null}
					{actions ? (
						<div data-slot="dialog-footer" className={cn(FOOTER, wide && WIDE_FOOTER)}>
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
	const host = useOverlayHost();
	// AlertDialog는 Base UI에서 항상 modal(문서 스크롤 잠금)이므로, 모음 시트 안에서는 비모달 Dialog로 그려 시트 스크롤을 막지 않는다.
	if (host.open) {
		return (
			<DialogPrimitive.Root
				data-slot="alert-dialog"
				open={open}
				modal={false}
				onOpenChange={(next) => onOpenChange?.(next)}
			>
				<DialogPrimitive.Portal data-slot="alert-dialog-portal" container={host.container}>
					<DialogPrimitive.Backdrop data-slot="alert-dialog-overlay" forceRender className={OVERLAY} />
					<DialogPrimitive.Popup
						role="alertdialog"
						data-slot="alert-dialog-content"
						data-monti-surface="popover"
						className={CONTENT}
					>
						<div data-slot="alert-dialog-header" className={HEADER}>
							<DialogPrimitive.Title data-slot="alert-dialog-title" className={TITLE}>
								{title}
							</DialogPrimitive.Title>
							{description ? (
								<DialogPrimitive.Description data-slot="alert-dialog-description" className={DESCRIPTION}>
									{description}
								</DialogPrimitive.Description>
							) : null}
						</div>
						<div data-slot="alert-dialog-footer" className={FOOTER}>
							<DialogPrimitive.Close data-slot="alert-dialog-cancel" render={<Button variant="quiet" />}>
								{cancelLabel}
							</DialogPrimitive.Close>
							<Button data-slot="alert-dialog-action" variant={danger ? "danger" : "primary"} onClick={onConfirm}>
								{confirmLabel}
							</Button>
						</div>
					</DialogPrimitive.Popup>
				</DialogPrimitive.Portal>
			</DialogPrimitive.Root>
		);
	}
	return (
		<AlertDialogPrimitive.Root data-slot="alert-dialog" open={open} onOpenChange={(next) => onOpenChange?.(next)}>
			<AlertDialogPrimitive.Portal data-slot="alert-dialog-portal">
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
