import { AlertDialog as BaseAlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import {
	createContext,
	type FormEvent,
	type ReactElement,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";
import { Close } from "../icons.ts";
import { Button } from "../primitives/button.tsx";
import { CutText } from "../primitives/cut-text.tsx";
import { IconButton } from "../primitives/icon-button.tsx";
import { useUiLabels } from "../primitives/labels.tsx";

/** 열릴 때의 포커스: 첫 글 입력 칸, 없으면 창 자체(그래서 열리는 순간 고리를 두른 버튼이 없다). */
function firstField(popup: HTMLElement | null): HTMLElement | null {
	return (
		popup?.querySelector<HTMLElement>(
			"input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([disabled]), textarea:not([disabled])",
		) ?? popup
	);
}

/** 창을 화면 대신 이 상자 안에 그린다(개요처럼 여러 창을 나란히 볼 때). 그 안의 창은 뒤를 막지 않는다. */
const StageContext = createContext<HTMLElement | null | undefined>(undefined);

/** 오버레이를 정해진 높이의 상자 안에 펼쳐 보이는 판. 창은 그 상자 안에 서고 화면 전체를 덮지 않는다. */
export function OverlayStage({ height = 420, children }: { height?: number; children: ReactNode }) {
	const [box, setBox] = useState<HTMLDivElement | null>(null);
	return (
		<div className="mt-overlay-stage" ref={setBox} style={{ height }}>
			<StageContext value={box}>{box ? children : null}</StageContext>
		</div>
	);
}

/** 판이 있으면 그 상자에, 없으면 문서 끝에 그린다. */
function useStage() {
	const stage = useContext(StageContext);
	return {
		container: stage ?? undefined,
		staged: stage ? "" : undefined,
		modal: stage === undefined || stage === null,
	};
}

/** 발이 일하는 동안 창을 잠근다(`DialogFormFooter lockWhileBusy`). */
const LockContext = createContext<(locked: boolean) => void>(() => {});

/** 제어형과 비제어형을 함께 받고, 잠긴 동안에는 닫히지 않는다. */
function useOpenState(
	open: boolean | undefined,
	defaultOpen: boolean | undefined,
	onOpenChange?: (open: boolean) => void,
) {
	const [inner, setInner] = useState(defaultOpen ?? false);
	const [locked, setLocked] = useState(false);
	const shown = open ?? inner;
	const change = (next: boolean) => {
		if (!next && locked) return;
		setInner(next);
		onOpenChange?.(next);
	};
	return { shown, change, locked, setLocked };
}

/** 제목과 그 뒤의 흐린 이름: 한 줄에 서고, 자리가 모자라면 이름이 먼저 줄어 "…"로 잘린다(제목은 줄을 바꾼다). */
function Title({ title, of }: { title: ReactNode; of?: string }) {
	if (of === undefined) return <>{title}</>;
	return (
		<span className="mt-overlay-title-line">
			<span className="mt-overlay-title-words">{title}</span>
			<span className="mt-overlay-of">
				<span aria-hidden="true">·</span>
				<CutText>{of}</CutText>
			</span>
		</span>
	);
}

interface OverlayBase {
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 여는 것(버튼 하나). 화면이 `open`을 쥐면 없어도 된다. */
	trigger?: ReactElement;
	/** 제목. 이름표라 줄을 바꾼다. */
	title: ReactNode;
	/** 제목만으로 무엇에 관한 창인지 모를 때 붙는 흐린 이름("값 바꾸기 · Anthropic 개인"). 값이라 길면 잘린다. */
	of?: string;
	/** 제목 아래 6px의 짧은 설명(결과만). */
	description?: ReactNode;
}

export interface DialogProps extends OverlayBase {
	/** 본문(필드). */
	children?: ReactNode;
	/** 오른쪽 아래의 버튼들: 보통 `DialogFormFooter`. */
	footer?: ReactNode;
	/** 폭: 기본 420px, `md` 480(필드 몇 개의 폼), `lg` 560, `xl` 680. */
	size?: "default" | "md" | "lg" | "xl";
	/** 주면 본문과 발이 폼이 된다: 필드 안의 Enter가 알약을 누른다. */
	onSubmit?: () => void;
}

/** 묻는 창: 화면 가운데, 페이지 바탕, 10px 모서리, 둘레 24px(아래 20px). 안의 버튼은 6px 모서리다. Tab은 창 안에 머문다. */
export function Dialog({
	open,
	defaultOpen,
	onOpenChange,
	trigger,
	title,
	of,
	description,
	children,
	footer,
	size = "default",
	onSubmit,
}: DialogProps) {
	const state = useOpenState(open, defaultOpen, onOpenChange);
	const stage = useStage();
	const submit = (event: FormEvent) => {
		event.preventDefault();
		onSubmit?.();
	};
	const inner = (
		<>
			{children !== undefined && <div className="mt-dialog-body">{children}</div>}
			{footer !== undefined && <div className="mt-dialog-footer">{footer}</div>}
		</>
	);
	return (
		<LockContext value={state.setLocked}>
			<BaseDialog.Root
				open={state.shown}
				onOpenChange={state.change}
				disablePointerDismissal={state.locked}
				modal={stage.modal}
			>
				{trigger && <BaseDialog.Trigger render={trigger} />}
				<BaseDialog.Portal container={stage.container}>
					<BaseDialog.Backdrop className="mt-overlay-backdrop" data-staged={stage.staged} />
					<BaseDialog.Viewport className="mt-dialog-viewport" data-staged={stage.staged}>
						<BaseDialog.Popup
							className="mt-dialog mt-surface"
							data-size={size}
							data-shape="square"
							initialFocus={() => null}
						>
							<PopupFocus />
							<div className="mt-dialog-head">
								<BaseDialog.Title className="mt-dialog-title">
									<Title title={title} of={of} />
								</BaseDialog.Title>
								{description !== undefined && (
									<BaseDialog.Description className="mt-dialog-description">{description}</BaseDialog.Description>
								)}
							</div>
							{onSubmit ? (
								<form className="mt-dialog-form" onSubmit={submit}>
									{inner}
								</form>
							) : (
								inner
							)}
						</BaseDialog.Popup>
					</BaseDialog.Viewport>
				</BaseDialog.Portal>
			</BaseDialog.Root>
		</LockContext>
	);
}

/** 창이 열린 뒤 첫 글 입력 칸(없으면 창)에 포커스를 둔다. */
function PopupFocus() {
	const [mark, setMark] = useState<HTMLSpanElement | null>(null);
	useEffect(() => {
		const popup = mark?.closest<HTMLElement>(".mt-dialog, .mt-alert, .mt-sheet") ?? null;
		const target = firstField(popup);
		if (target === popup) popup?.setAttribute("tabindex", "-1");
		target?.focus({ preventScroll: true });
	}, [mark]);
	return <span ref={setMark} hidden />;
}

export interface DialogFormFooterProps {
	/** 알약의 말("추가", "저장"). */
	submitLabel: string;
	/** 요청이 도는 동안 알약이 보일 말("확인 중…"). */
	busyLabel?: string;
	busy?: boolean;
	/** 요청이 도는 동안 창을 떠날 수 없다: "취소"가 꺼지고 Esc와 창 밖 누르기도 아무 일을 하지 않는다. */
	lockWhileBusy?: boolean;
	/** 위험한 결정의 알약(빨강). */
	tone?: "danger";
	cancelLabel?: string;
	/** "취소"를 누르면(없으면 창을 닫는다). */
	onCancel?: () => void;
}

/** 폼을 담은 창의 발: "취소"(ghost)와 알약 하나(보내는 버튼). 알약은 꺼지지 않는다: 누른 그때 고칠 칸이 까닭을 말한다. */
export function DialogFormFooter({
	submitLabel,
	busyLabel,
	busy = false,
	lockWhileBusy,
	tone,
	cancelLabel,
	onCancel,
}: DialogFormFooterProps) {
	const labels = useUiLabels();
	const lock = useContext(LockContext);
	const locked = busy && lockWhileBusy === true;
	useEffect(() => {
		lock(locked);
		return () => lock(false);
	}, [lock, locked]);
	const cancel = (
		<Button type="button" variant="ghost" disabled={locked} onClick={onCancel}>
			{cancelLabel ?? labels.cancel}
		</Button>
	);
	return (
		<>
			{onCancel ? cancel : <BaseDialog.Close render={cancel} />}
			<Button
				type="submit"
				variant={tone === "danger" ? "danger" : "primary"}
				loading={busy}
				reserve={busyLabel ? [busyLabel] : undefined}
			>
				{busy && busyLabel ? busyLabel : submitLabel}
			</Button>
		</>
	);
}

export interface AlertDialogProps extends OverlayBase {
	/** 설명 아래 덧붙는 것(건드리는 것의 목록). */
	children?: ReactNode;
	/** "취소" 뒤의 답: 하는 답이 알약, 그대로 두는 답은 그 앞의 `secondary`. */
	actions: ReactNode;
	/** 맨 앞(왼쪽)에 서는 위험한 답(빨간 ghost). */
	danger?: ReactNode;
	/** "취소"의 말. `null`이면 "취소"가 없다(그대로 두는 답이 `actions`에 있을 때). */
	cancelLabel?: string | null;
	/** 세 답이 한 줄에 서는 넓은 창(520px). */
	wide?: boolean;
}

/** 먼저 답해야 하는 물음. 자기 버튼이나 Esc로만 닫힌다(창 밖 누르기는 닫지 않는다). */
export function AlertDialog({
	open,
	defaultOpen,
	onOpenChange,
	trigger,
	title,
	of,
	description,
	children,
	actions,
	danger,
	cancelLabel,
	wide,
}: AlertDialogProps) {
	const labels = useUiLabels();
	const state = useOpenState(open, defaultOpen, onOpenChange);
	const stage = useStage();
	return (
		<BaseAlertDialog.Root open={state.shown} onOpenChange={state.change}>
			{trigger && <BaseAlertDialog.Trigger render={trigger} />}
			<BaseAlertDialog.Portal container={stage.container}>
				<BaseAlertDialog.Backdrop className="mt-overlay-backdrop" data-staged={stage.staged} />
				<BaseAlertDialog.Viewport className="mt-dialog-viewport" data-staged={stage.staged}>
					<BaseAlertDialog.Popup
						className="mt-alert mt-dialog mt-surface"
						data-size={wide ? "wide" : "default"}
						data-shape="square"
						initialFocus={() => null}
					>
						<PopupFocus />
						<div className="mt-dialog-head">
							<BaseAlertDialog.Title className="mt-dialog-title">
								<Title title={title} of={of} />
							</BaseAlertDialog.Title>
							{description !== undefined && (
								<BaseAlertDialog.Description className="mt-dialog-description">
									{description}
								</BaseAlertDialog.Description>
							)}
						</div>
						{children !== undefined && <div className="mt-dialog-body">{children}</div>}
						<div className="mt-dialog-footer">
							{danger !== undefined && <span className="mt-dialog-footer-start">{danger}</span>}
							{cancelLabel !== null && (
								<BaseAlertDialog.Close render={<Button variant="ghost">{cancelLabel ?? labels.cancel}</Button>} />
							)}
							{actions}
						</div>
					</BaseAlertDialog.Popup>
				</BaseAlertDialog.Viewport>
			</BaseAlertDialog.Portal>
		</BaseAlertDialog.Root>
	);
}

export interface SheetProps extends Omit<OverlayBase, "description"> {
	/** 본문: 필드(사이 20px) 또는 `SheetSection`들(사이 40px). 시트보다 길면 스크롤된다. */
	children: ReactNode;
	/** 발의 버튼들: 보통 `DialogFormFooter`. */
	footer?: ReactNode;
	/** 발의 왼쪽 끝에 홀로 서는, 시트가 다루는 것을 지우는 동작(`ghost-danger`). */
	footerStart?: ReactNode;
	/** 떠날 수 없는 동안: ×가 없다. */
	closable?: boolean;
	onSubmit?: () => void;
}

/** 만드는 창: 오른쪽에서 열리는 520px 판(도구 바탕, 각진 모서리, 왼쪽 선), 48px 머리(13px 600 제목과 ×), 아래에 발. */
export function Sheet({
	open,
	defaultOpen,
	onOpenChange,
	trigger,
	title,
	of,
	children,
	footer,
	footerStart,
	closable = true,
	onSubmit,
}: SheetProps) {
	const labels = useUiLabels();
	const state = useOpenState(open, defaultOpen, onOpenChange);
	const stage = useStage();
	const submit = (event: FormEvent) => {
		event.preventDefault();
		onSubmit?.();
	};
	const inner = (
		<>
			<div className="mt-sheet-body">{children}</div>
			{(footer !== undefined || footerStart !== undefined) && (
				<div className="mt-sheet-footer">
					{footerStart !== undefined && <span className="mt-dialog-footer-start">{footerStart}</span>}
					{footer}
				</div>
			)}
		</>
	);
	return (
		<LockContext value={state.setLocked}>
			<BaseDialog.Root
				open={state.shown}
				onOpenChange={state.change}
				disablePointerDismissal={state.locked}
				modal={stage.modal}
			>
				{trigger && <BaseDialog.Trigger render={trigger} />}
				<BaseDialog.Portal container={stage.container}>
					<BaseDialog.Backdrop className="mt-overlay-backdrop" data-staged={stage.staged} />
					<BaseDialog.Popup className="mt-sheet mt-surface" data-staged={stage.staged} initialFocus={() => null}>
						<PopupFocus />
						<div className="mt-sheet-head">
							<BaseDialog.Title className="mt-sheet-title">
								<Title title={title} of={of} />
							</BaseDialog.Title>
							{closable && !state.locked && (
								<BaseDialog.Close
									render={
										<IconButton label={labels.close}>
											<Close />
										</IconButton>
									}
								/>
							)}
						</div>
						{onSubmit ? (
							<form className="mt-sheet-form" onSubmit={submit}>
								{inner}
							</form>
						) : (
							inner
						)}
					</BaseDialog.Popup>
				</BaseDialog.Portal>
			</BaseDialog.Root>
		</LockContext>
	);
}

/** 시트 본문의 제목 있는 한 부분: 14px 600 제목, 그 아래 18px 간격의 필드. 선 없이 여백(40px)으로 나뉜다. */
export function SheetSection({ title, children }: { title?: ReactNode; children: ReactNode }) {
	return (
		<section className="mt-sheet-section">
			{title !== undefined && <h3 className="mt-sheet-section-title">{title}</h3>}
			{children}
		</section>
	);
}

/** 묻는 일이 무엇을 건드리는지 한 줄씩 적는 상자(설명 아래): 도구 바탕, 6px 모서리, 안쪽 12 · 14px, 줄 사이 8px, 13px `fg-muted`. */
export function AlertDialogEffects({ children }: { children: ReactNode }) {
	return <ul className="mt-dialog-effects">{children}</ul>;
}

export interface AlertDialogEffectProps {
	/** 16px 흐린 아이콘(첫 줄 가운데에 선다). */
	icon: ReactNode;
	/** 문장. 꼭 알아야 할 말은 `<strong>`으로 감싸 먹색 600으로 둔다. 길면 줄을 바꾼다. */
	children: ReactNode;
}

/** 건드리는 것 한 줄: 아이콘, 8px 뒤에 문장. */
export function AlertDialogEffect({ icon, children }: AlertDialogEffectProps) {
	return (
		<li className="mt-dialog-effect">
			<span className="mt-dialog-effect-icon" aria-hidden="true">
				{icon}
			</span>
			<span className="mt-dialog-effect-text">{children}</span>
		</li>
	);
}
