import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { type ComponentProps, type ReactNode, type RefObject, useRef, useState } from "react";
import { ScrollArea } from "../components/ui/scroll-area.tsx";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { Button, Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { OverlayHostProvider, useOverlayHost } from "../lib/overlay-host.tsx";
import { SurfaceProvider } from "../lib/surface.tsx";
import { cn } from "../lib/utils.ts";

// shadcn/ui(base-nova) dialog · alert-dialog를 한 부품씩으로 묶었다. 떠 있는 판(popover) · block 모서리 · shadow-float.

const OVERLAY = "fixed inset-0 isolate bg-overlay popup-fade-motion popup-quick-motion";

const CONTENT =
	"fixed top-1/2 left-1/2 flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-hidden rounded-block sm:max-w-96 bg-popover p-5 font-sans text-ink shadow-float outline-none popup-scale-motion popup-quick-motion";

const HEADER = "flex flex-col gap-1.5";
const HEADER_ROW = "flex min-h-8 items-center justify-between gap-3";
const HEADER_END = "flex flex-none items-center gap-2";
const TITLE = "min-w-0 flex-1 truncate text-type-heading";
const TITLE_LG = "min-w-0 flex-1 truncate text-type-heading-lg";
const DESCRIPTION = "text-ink-soft text-type-menu";
const FOOTER = "flex justify-end gap-2 pt-1";
const FOOTER_START = "me-auto flex min-w-0 items-center";
/** `danger` 확인 창(목록 없는 짧은 경고)은 취소·확인 모두 투명 텍스트 버튼이라 간격과 바닥 여백을 보정한다. */
const DANGER_CONTENT = "gap-3 pb-4";
const DANGER_FOOTER = "pt-0";
/** `children` 본문이 있는 확인 창은 머리 · 본문 · 버튼 줄 3구획을 판 끝까지 닿는 1px 선으로 나눈다. */
const BODY_CONTENT = "gap-0 p-0";
const BODY_HEADER = "border-line border-b px-5 pt-4 pb-3.5";
const BODY_FOOTER = "border-line border-t p-3";

/** 넓은 대화상자: 높이를 592px(미디어 격자 두 줄 반)로 고정해 찾은 개수가 달라져도 창이 출렁이지 않는다. 내용은 버튼 줄 위 선까지 스크롤된다. */
const WIDE_CONTENT = "h-148 max-h-[calc(100%-2rem)] sm:max-w-[min(54rem,calc(100%-2rem))]";
/**
 * 두 구역 대화상자: 폭 760px(본문 512 + 곁 248), 높이 600px. 담긴 것을 바꿔도 앞뒤로 넘기는 바닥 줄의 단추가 제자리에 있도록 높이를
 * 고정한다. 두 구역이 판 끝까지 닿아 저마다 제 바탕을 칠한다.
 * 좁은 창(640px 미만)에서는 높이가 내용을 따라 400~672px이고, 곁 구역이 본문 아래로 내려가 창의 45%까지만 차지해 본문을 밀어내지 않는다.
 */
const SPLIT_CONTENT =
	"min-h-[min(25rem,calc(100dvh-2rem))] max-h-[min(42rem,calc(100dvh-2rem))] gap-0 bg-block p-0 sm:h-[min(37.5rem,calc(100dvh-2rem))] sm:max-w-[min(47.5rem,calc(100%-2rem))] sm:flex-row";
const SPLIT_MAIN = "flex min-h-0 min-w-0 flex-1 flex-col";
const SPLIT_SIDE =
	"flex max-h-[45dvh] min-h-0 flex-none flex-col border-line border-t bg-frame sm:max-h-none sm:w-62 sm:border-s sm:border-t-0";
/** 넓은 대화상자의 버튼 줄: 판 가장자리까지 닿는 49px 띠(선 1 + 위아래 10 + 28px 버튼). 버튼은 `size="sm"`으로 준다. */
const WIDE_FOOTER = "-mx-5 -mb-5 border-line border-t px-3 py-2.5";

interface DialogBaseProps {
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	title: ReactNode;
	/** 닫기 버튼의 접근성 이름(`닫기`). */
	closeLabel?: string;
	/** 닫힌 뒤 초점을 둘 곳. 안 주면 연 버튼으로 돌아간다. 창이 열린 사이 연 버튼이 사라질 수 있을 때 준다. */
	finalFocus?: RefObject<HTMLElement | null>;
	children?: ReactNode;
}

export interface DialogProps extends DialogBaseProps {
	side?: undefined;
	/** 너비. 기본 `"md"`(384px), `"lg"`(864px, 높이 고정 격자용). */
	size?: "md" | "lg";
	description?: ReactNode;
	/** 제목 줄 오른쪽 끝(닫기 버튼 왼쪽)에 나란히 서는 도구(검색창 · 올리기 등). */
	headerActions?: ReactNode;
	/** 오른쪽 아래에 모이는 버튼들. */
	actions?: ReactNode;
	/** 버튼 줄의 왼쪽 빈자리에 서는 짧은 상태 글. 나타나고 사라져도 창 높이가 그대로다. `actions`가 있을 때만 보인다. */
	footerStart?: ReactNode;
}

/** 곁 구역에 놓는 것. 스크롤되는 것은 `children`뿐이고 머리 줄과 바닥 줄은 늘 제자리에 남는다. */
export interface DialogSide {
	/** 구역의 접근성 이름. */
	label: string;
	/** 머리 줄(선 위) 왼쪽. */
	start?: ReactNode;
	/** 머리 줄 오른쪽, 닫기 버튼 앞에 서는 아이콘 버튼들. */
	tools?: ReactNode;
	/** 바닥 줄(앞뒤로 넘기기 등). 선 아래에 붙는다. */
	footer?: ReactNode;
	children?: ReactNode;
}

/** 본문(흰 판)과 곁(틀 바탕) 두 구역으로 나뉜 대화상자. 제목은 화면 읽기 프로그램에만 남고, 닫기 버튼은 곁 구역 머리 끝에 선다. */
export interface SplitDialogProps extends DialogBaseProps {
	side: DialogSide;
	/** 본문 구역 맨 위에 고정되어 본문을 내려도 남는 알림(`Banner`). */
	notice?: ReactNode;
	/** 지금 담은 것의 id. 창을 연 채 다른 것으로 바꾸면 두 구역이 새로 시작하고(스크롤도 맨 위), 머리 줄 · 바닥 줄과 초점은 남는다. */
	contentKey?: string;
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

/** 열린 판의 마지막 표시만 닫히는 동안 유지하고 퇴장이 완료되면 놓는다. 열린 판은 항상 현재 값을 쓴다. */
function useDialogPresentation<T extends object>(props: T, open: boolean | undefined, defaultOpen = false) {
	const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
	const showing = open ?? uncontrolledOpen;
	const [shown, setShown] = useState<T | null>(() => (showing ? props : null));
	if (showing && shown !== props) setShown(props);

	return {
		presentation: showing ? props : (shown ?? props),
		closing: !showing && shown !== null,
		changed(next: boolean) {
			if (open === undefined) setUncontrolledOpen(next);
		},
		completed(next: boolean) {
			if (!next && !showing) setShown(null);
		},
	};
}

/** 가운데 뜨는 대화상자. 닫기 버튼 · Escape · 바깥 클릭으로 닫힌다. 안의 편집기가 쓴 Escape로는 닫히지 않는다. `side`를 주면 두 구역으로 나뉜다. */
export function Dialog(props: DialogProps | SplitDialogProps) {
	const { open, defaultOpen, onOpenChange, finalFocus } = props;
	const host = useOverlayHost();
	const popup = useRef<HTMLDivElement>(null);
	const { presentation, closing, changed, completed } = useDialogPresentation(props, open, defaultOpen);
	const split = presentation.side !== undefined;
	const size = split ? "split" : (presentation.size ?? "md");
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
				} else {
					changed(next);
					onOpenChange?.(next);
				}
			}}
			onOpenChangeComplete={completed}
		>
			<DialogPrimitive.Portal data-slot="dialog-portal" container={host.container}>
				<DialogPrimitive.Backdrop data-slot="dialog-overlay" forceRender={host.open} className={OVERLAY} />
				<DialogPrimitive.Popup
					ref={popup}
					data-slot="dialog-content"
					inert={closing || undefined}
					data-size={size}
					data-monti-surface={split ? "block" : "popover"}
					// 두 구역 창은 읽는 창이라 창 자체가 초점을 받는다. 입력칸이나 말풍선 달린 버튼에서 시작하지 않는다.
					initialFocus={split ? popup : undefined}
					finalFocus={finalFocus}
					className={cn(CONTENT, size === "lg" && WIDE_CONTENT, split && SPLIT_CONTENT)}
				>
					{presentation.side === undefined ? <SingleZone {...presentation} /> : <SplitZones {...presentation} />}
				</DialogPrimitive.Popup>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	);
}

/** 앱 화면의 층은 이 창 아래에 깔린다. 안의 편집기가 띄우는 메뉴 · 막대가 그 층에 붙어 창 뒤로 숨지 않게 끊는다. */
function DialogLayers({ children }: { children: ReactNode }) {
	return (
		<OverlayHostProvider workspaceLayer={undefined} scrollLayer={undefined} viewport={undefined}>
			{children}
		</OverlayHostProvider>
	);
}

/** 제목 줄 · 본문 · 버튼 줄이 위에서 아래로 쌓인 한 구역. */
function SingleZone(inputProps: DialogProps) {
	const uiText = useUiMessages();
	const {
		size = "md",
		title,
		description,
		closeLabel = uiText.close,
		headerActions,
		actions,
		footerStart,
		children,
	} = inputProps;

	const wide = size === "lg";
	return (
		<>
			<div data-slot="dialog-header" className={HEADER}>
				<div className={HEADER_ROW}>
					<DialogPrimitive.Title data-slot="dialog-title" className={wide ? TITLE_LG : TITLE}>
						{title}
					</DialogPrimitive.Title>
					<div className={HEADER_END}>
						{headerActions}
						<CloseButton label={closeLabel} />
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
					<DialogLayers>{children}</DialogLayers>
				</div>
			) : null}
			{actions ? (
				<div data-slot="dialog-footer" className={cn(FOOTER, wide && WIDE_FOOTER)}>
					{footerStart === undefined ? null : (
						<div data-slot="dialog-footer-start" className={FOOTER_START}>
							{footerStart}
						</div>
					)}
					{actions}
				</div>
			) : null}
		</>
	);
}

/** `small`은 곁 구역의 14px 아이콘 버튼들과 나란히 설 때다. 나머지 속성은 `Tooltip`이 감쌀 때 건네는 것이다. */
function CloseButton({
	label,
	small = false,
	...trigger
}: { label: string; small?: boolean } & ComponentProps<typeof DialogPrimitive.Close>) {
	return (
		<DialogPrimitive.Close
			{...trigger}
			data-slot="dialog-close"
			render={<Button variant="quiet" size="sm" iconOnly aria-label={label} />}
		>
			<Icon icon={X} size={small ? "sm" : undefined} />
		</DialogPrimitive.Close>
	);
}

/** 본문 구역과 곁 구역. 저마다 따로 스크롤한다. */
function SplitZones(inputProps: SplitDialogProps) {
	const uiText = useUiMessages();
	const { title, closeLabel = uiText.close, side, notice, contentKey, children } = inputProps;

	return (
		<DialogLayers>
			<DialogPrimitive.Title data-slot="dialog-title" className="sr-only">
				{title}
			</DialogPrimitive.Title>
			<div data-slot="dialog-body" className={SPLIT_MAIN}>
				<SurfaceProvider value="block">
					{notice ? <div className="flex-none px-5 pt-5">{notice}</div> : null}
					<ScrollArea key={contentKey} corner="none">
						<div className="flex min-w-0 flex-1 flex-col p-5">{children}</div>
					</ScrollArea>
				</SurfaceProvider>
			</div>
			<section data-slot="dialog-side" data-monti-surface="frame" aria-label={side.label} className={SPLIT_SIDE}>
				<SurfaceProvider value="frame">
					{/* 왼쪽 글자 버튼의 글이 아래 내용과 같은 20px 선에 서도록 버튼 안쪽 여백(10px)만큼 당긴다. */}
					<div
						data-slot="dialog-side-header"
						className="flex h-13 flex-none items-center gap-1 border-line border-b ps-2.5 pe-3"
					>
						<div className="flex min-w-0 flex-1 items-center">{side.start}</div>
						{side.tools}
						<Tooltip label={closeLabel}>
							<CloseButton label={closeLabel} small />
						</Tooltip>
					</div>
					<ScrollArea key={contentKey} corner="none">
						{/* `FloatingPanel` 본문과 같은 여백이라 `SectionStack`의 선이 구역 끝에서 끝까지 선다. */}
						<div data-slot="dialog-side-body" className="px-5 py-4">
							{side.children}
						</div>
					</ScrollArea>
					{side.footer ? (
						<div data-slot="dialog-side-footer" className="flex-none border-line border-t py-2.5 ps-5 pe-3">
							{side.footer}
						</div>
					) : null}
				</SurfaceProvider>
			</section>
		</DialogLayers>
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
export function ConfirmDialog(inputProps: ConfirmDialogProps) {
	const uiText = useUiMessages();
	const { open, onOpenChange, pending = false, onConfirm } = inputProps;
	const { presentation, closing, changed, completed } = useDialogPresentation(inputProps, open);
	const {
		title,
		description,
		confirmLabel,
		cancelLabel = uiText.cancel,
		danger,
		pending: shownPending = false,
		children,
	} = presentation;

	const host = useOverlayHost();
	const hasBody = children !== undefined && children !== null && children !== false;
	// AlertDialog = Dialog + 늘 modal · 바깥 클릭으로 닫히지 않음 · alertdialog 역할(Base UI useRenderDialogRoot).
	// 모음 시트에서 modal을 끌 수 있게(시트 스크롤을 잠그지 않게) Dialog로 짓고 셋을 직접 준다.
	return (
		<DialogPrimitive.Root
			data-slot="alert-dialog"
			open={open}
			modal={!host.open}
			disablePointerDismissal
			onOpenChange={(next) => {
				changed(next);
				if (!pending) onOpenChange?.(next);
			}}
			onOpenChangeComplete={completed}
		>
			<DialogPrimitive.Portal data-slot="alert-dialog-portal" container={host.container}>
				<DialogPrimitive.Backdrop data-slot="alert-dialog-overlay" forceRender={host.open} className={OVERLAY} />
				<DialogPrimitive.Popup
					role="alertdialog"
					data-slot="alert-dialog-content"
					inert={closing || undefined}
					data-monti-surface="popover"
					className={cn(CONTENT, hasBody ? BODY_CONTENT : danger && DANGER_CONTENT)}
				>
					<div data-slot="alert-dialog-header" className={cn(HEADER, hasBody && BODY_HEADER)}>
						<DialogPrimitive.Title data-slot="alert-dialog-title" className={TITLE}>
							{title}
						</DialogPrimitive.Title>
						{description ? (
							<DialogPrimitive.Description data-slot="alert-dialog-description" className={DESCRIPTION}>
								{description}
							</DialogPrimitive.Description>
						) : null}
					</div>
					{hasBody ? (
						<div data-slot="alert-dialog-body" className="min-h-0 flex-1 overflow-y-auto px-5 py-3.5">
							{children}
						</div>
					) : null}
					<div data-slot="alert-dialog-footer" className={cn(FOOTER, hasBody ? BODY_FOOTER : danger && DANGER_FOOTER)}>
						<DialogPrimitive.Close
							data-slot="alert-dialog-cancel"
							disabled={shownPending}
							render={<Button variant="quiet" disabled={shownPending} />}
						>
							{cancelLabel}
						</DialogPrimitive.Close>
						<Button
							data-slot="alert-dialog-action"
							variant={danger ? "danger" : "primary"}
							loading={shownPending}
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
