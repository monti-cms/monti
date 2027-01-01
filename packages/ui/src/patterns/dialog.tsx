import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";
import { OverlayHostProvider, useOverlayHost } from "../lib/overlay-host.tsx";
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
const TITLE_LG = "min-w-0 flex-1 truncate text-type-heading-lg";
const DESCRIPTION = "text-ink-soft text-type-menu";
const FOOTER = "flex justify-end gap-2 pt-1";
/** `danger` 확인 창은 취소·확인 모두 투명 텍스트 버튼이라 버튼 안쪽 상·하 여백을 감안해 간격과 바닥 여백을 보정한다. */
const DANGER_CONTENT = "gap-3 pb-4";
const DANGER_FOOTER = "pt-0";

/** 넓은 대화상자: 높이를 592px(미디어 격자 두 줄 반)로 고정해 찾은 개수가 달라져도 창이 출렁이지 않는다. 내용은 버튼 줄 위 선까지 스크롤된다. */
const WIDE_CONTENT = "h-148 max-h-[calc(100%-2rem)] sm:max-w-[min(54rem,calc(100%-2rem))]";
/** 읽기 · 편집 대화상자: 내용 높이에 맞춰 자라며(최대 704px) 한 열 본문에 맞춘 640px 폭. 스크롤바가 판 오른쪽 끝에 바로 붙는다. */
const READING_CONTENT = "max-h-[min(44rem,calc(100%-2rem))] sm:max-w-[min(40rem,calc(100%-2rem))]";
/** 넓은 · 읽기 대화상자의 버튼 줄: 판 가장자리까지 닿는 49px 띠(선 1 + 위아래 10 + 28px 버튼). 버튼은 `size="sm"`으로 준다. */
const WIDE_FOOTER = "-mx-5 -mb-5 border-line border-t dark:border-line-soft px-3 py-2.5";

export interface DialogProps {
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 너비. 기본 `"md"`(384px), `"reading"`(640px, 내용 높이 맞춤 본문 읽기 · 편집용), `"lg"`(864px, 높이 고정 격자용). */
	size?: "md" | "reading" | "lg";
	title: ReactNode;
	/** 제목을 시각적으로 감추고 화면 읽기 프로그램에만 남긴다. 본문 안에 직접 편집하는 제목이 있을 때 쓴다. */
	hideTitle?: boolean;
	/** `hideTitle`일 때 상단바 왼쪽에 놓는 보조 내용(저장 상태 등). */
	headerStart?: ReactNode;
	description?: ReactNode;
	/** 닫기 버튼의 접근성 이름(`닫기`). */
	closeLabel?: string;
	/** 제목 줄 오른쪽 끝(닫기 버튼 왼쪽)에 나란히 서는 도구(검색창 · 올리기 등). */
	headerActions?: ReactNode;
	/** 오른쪽 아래에 모이는 버튼들. */
	actions?: ReactNode;
	children?: ReactNode;
}

const handledEscapes = new WeakSet<Event>();

/** 안의 편집기가 띄운 메뉴 · 막대를 이 Escape로 실제로 닫았을 때 부른다. 이 표시가 있는 Escape로는 대화상자가 닫히지 않는다. */
export function markDialogEscapeHandled(event: Event): void {
	handledEscapes.add(event);
}

/** 안의 편집기가 실제로 닫은 Escape이거나, 편집기가 띄운 판(`Anchored`)이 저를 닫는 데 쓸 Escape인지. */
const isHandledInside = (event: Event): boolean =>
	handledEscapes.has(event) ||
	(event.target instanceof Element && event.target.closest('[data-slot="anchored"]') !== null);

/** 가운데 뜨는 대화상자. 닫기 버튼 · Escape · 바깥 클릭으로 닫힌다. 안의 편집기가 쓴 Escape로는 닫히지 않는다. */
export function Dialog({
	open,
	defaultOpen,
	onOpenChange,
	size = "md",
	title,
	hideTitle = false,
	headerStart,
	description,
	closeLabel = "닫기",
	headerActions,
	actions,
	children,
}: DialogProps) {
	const host = useOverlayHost();
	const wide = size === "lg";
	const reading = size === "reading";
	const flushFooter = wide || reading;
	return (
		<DialogPrimitive.Root
			data-slot="dialog"
			open={open}
			defaultOpen={defaultOpen}
			modal={host.open ? false : undefined}
			onOpenChange={(next, details) => {
				if (details.reason === "escape-key" && isHandledInside(details.event)) {
					details.cancel();
					// 띄운 판이 `window`에서 듣는 Escape까지 가야 그 판이 닫힌다.
					details.allowPropagation();
				} else onOpenChange?.(next);
			}}
		>
			<DialogPrimitive.Portal data-slot="dialog-portal" container={host.container}>
				<DialogPrimitive.Backdrop data-slot="dialog-overlay" forceRender={host.open} className={OVERLAY} />
				<DialogPrimitive.Popup
					data-slot="dialog-content"
					data-size={size}
					data-monti-surface="popover"
					className={cn(CONTENT, wide && WIDE_CONTENT, reading && READING_CONTENT)}
				>
					<div data-slot="dialog-header" className={HEADER}>
						<div className={HEADER_ROW}>
							<DialogPrimitive.Title
								data-slot="dialog-title"
								className={hideTitle ? "sr-only" : wide ? TITLE_LG : TITLE}
							>
								{title}
							</DialogPrimitive.Title>
							{hideTitle ? <div className="flex min-w-0 flex-1 items-center gap-2">{headerStart}</div> : null}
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
							className={cn(
								reading
									? "-mx-5 flex min-h-0 flex-1 flex-col overflow-hidden"
									: "-m-1 min-h-0 flex-1 overflow-y-auto p-1",
								flushFooter && actions && (reading ? "-mb-4" : "-mb-4 pb-4"),
								reading && !actions && "-mb-5",
							)}
						>
							{/* 앱 화면의 층은 이 창 아래에 깔린다. 안의 편집기가 띄우는 메뉴 · 막대가 그 층에 붙어 창 뒤로 숨지 않게 끊는다. */}
							<OverlayHostProvider workspaceLayer={undefined} scrollLayer={undefined} viewport={undefined}>
								{children}
							</OverlayHostProvider>
						</div>
					) : null}
					{actions ? (
						<div data-slot="dialog-footer" className={cn(FOOTER, flushFooter && WIDE_FOOTER)}>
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
	/** 확인한 일이 진행 중이다. 두 버튼을 모두 막고 Escape로도 닫히지 않는다. */
	pending?: boolean;
	onConfirm: () => void;
	/** 설명 아래의 덧붙일 내용(함께 달라지는 것의 목록, 실패한 까닭). 길면 제 안에서 스크롤한다. */
	children?: ReactNode;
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
	pending = false,
	onConfirm,
	children,
}: ConfirmDialogProps) {
	const host = useOverlayHost();
	// AlertDialog = Dialog + 늘 modal · 바깥 클릭으로 닫히지 않음 · alertdialog 역할(Base UI useRenderDialogRoot).
	// 모음 시트에서 modal을 끌 수 있게(시트 스크롤을 잠그지 않게) Dialog로 짓고 셋을 직접 준다.
	return (
		<DialogPrimitive.Root
			data-slot="alert-dialog"
			open={open}
			modal={!host.open}
			disablePointerDismissal
			onOpenChange={(next) => {
				if (!pending) onOpenChange?.(next);
			}}
		>
			<DialogPrimitive.Portal data-slot="alert-dialog-portal" container={host.container}>
				<DialogPrimitive.Backdrop data-slot="alert-dialog-overlay" forceRender={host.open} className={OVERLAY} />
				<DialogPrimitive.Popup
					role="alertdialog"
					data-slot="alert-dialog-content"
					data-monti-surface="popover"
					className={cn(CONTENT, danger && DANGER_CONTENT)}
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
					{children ? (
						<div data-slot="alert-dialog-body" className="-m-1 min-h-0 flex-1 overflow-y-auto p-1">
							{children}
						</div>
					) : null}
					<div data-slot="alert-dialog-footer" className={cn(FOOTER, danger && DANGER_FOOTER)}>
						<DialogPrimitive.Close
							data-slot="alert-dialog-cancel"
							disabled={pending}
							render={<Button variant="quiet" disabled={pending} />}
						>
							{cancelLabel}
						</DialogPrimitive.Close>
						<Button
							data-slot="alert-dialog-action"
							variant={danger ? "danger" : "primary"}
							loading={pending}
							onClick={onConfirm}
						>
							{confirmLabel}
						</Button>
					</div>
				</DialogPrimitive.Popup>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	);
}
