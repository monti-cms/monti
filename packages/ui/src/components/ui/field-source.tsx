import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { Field as FieldPrimitive } from "@base-ui/react/field";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { type ReactNode, use, useRef, useState } from "react";
import { useOverlayHost } from "../../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../../lib/popup.ts";
import { cn } from "../../lib/utils.ts";
import { FieldMarkId } from "./ai-mark.tsx";
import { Button, buttonVariants } from "./button.tsx";
import { SOURCE_CARD, SourceCardSections, SourceCardText } from "./source-card.tsx";

// 번역 칸의 원문 값과 상태. 컨트롤 바로 아래에 한 줄로 선다. 확인한 칸(`seen`)에는 부르는 쪽이 그리지 않는다.
// 평소에는 현재 원문 1줄 말줄임 + 끝에 `확인`(`unseen`) 또는 `바뀜`(`outdated`) 단추만 둔다.
// 원문 줄이나 `바뀜`을 누르면 `SourceBlock`과 같은 떠 있는 카드가 왼쪽에 열려 전문·비교와 `확인`을 보인다.
// 카드는 머리(칸 이름 · 상태 · `×`) | 스크롤하는 몸 | 바닥(`extra` · `확인`) 세 구역이다.
// 카드가 열린 채 같은 Field의 입력칸을 눌러 타이핑해도 카드가 닫히지 않는다.

export interface FieldSourceLabels {
	/** `unseen` 카드 제목. 기본 `원문`. */
	source: string;
	/** 단추 글자. 기본 `확인`. */
	confirm: string;
	/** 원문이 바뀌었을 때 끝 단추 글자. 기본 `바뀜`. */
	changed: string;
	/** `outdated` 카드 제목. 기본 `원문이 바뀌었어요`. */
	changedTitle: string;
	/** 카드의 `×`. 기본 `닫기`. */
	close: string;
}

export interface FieldSourceProps {
	/** 아직 확인하지 않은 칸(`unseen`)이나 확인한 뒤 원문이 바뀐 칸(`outdated`). */
	state: "unseen" | "outdated";
	/** 지금 원문 값(글 · 칩 · 미디어 이름 등). 평소에는 1줄 말줄임으로 보이고, `detail`이 없으면 카드를 열 때 전문이 보인다. */
	children: ReactNode;
	/** `unseen` 카드에 보일 펼친 모습. 1줄 미리보기와 따로 보일 것(긴 목록, 미디어 미리보기)이 있을 때 준다. */
	detail?: ReactNode;
	/** 원문이 바뀐 칸의 비교(SourceDiff). 주면 `outdated` 카드 안에 보인다. */
	diff?: ReactNode;
	/** 카드가 열렸는지. 주면 바깥이 정하고, 없으면 `defaultOpen`에서 시작해 스스로 기억한다. */
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 카드가 열리는 쪽. 글 설정 같은 오른쪽 패널에서는 아래 칸을 가리지 않게 `left`(기본)로 연다. */
	cardSide?: "left" | "bottom";
	onConfirm: () => void;
	/** 칸 이름. 단추의 접근성 이름에 붙는다(`요약 확인` · `요약 바뀜` · `요약 원문`). */
	name?: string;
	/** `확인` 뒤에 붙는 단추(나중에 AI). */
	extra?: ReactNode;
	disabled?: boolean;
	labels?: Partial<FieldSourceLabels>;
}

const FOCUSABLE_IN_FIELD = 'input:not([aria-hidden="true"]), textarea, button, [tabindex]:not([tabindex="-1"])';

function staysInField(row: HTMLElement | null, details: { reason: string; event: Event }) {
	const container = row?.closest('[data-slot="field"]') ?? row;
	if (!container) return false;
	if (details.reason === "outside-press") {
		return details.event.target instanceof Node && container.contains(details.event.target);
	}
	if (details.reason === "focus-out" && details.event instanceof FocusEvent) {
		return details.event.relatedTarget instanceof Node && container.contains(details.event.relatedTarget);
	}
	return false;
}

/** 확인 뒤 이 줄이 사라질 때 초점이 BODY로 빠지지 않게 다음 미확인 원문 줄이나 같은 칸 컨트롤을 찾아 둔다. */
function nextFocusAfterConfirm(row: HTMLElement | null): HTMLElement | null {
	if (!row) return null;
	const scope = row.closest('[data-slot="floating-panel-body"], form') ?? row.parentElement;
	if (scope) {
		const rows = [...scope.querySelectorAll<HTMLElement>('[data-slot="field-source"]')];
		const index = rows.indexOf(row);
		const neighbor = rows[index + 1] ?? rows[index - 1];
		const target = neighbor?.querySelector<HTMLElement>(
			'[data-slot="field-source-changed"], [data-slot="field-source-confirm"], [data-slot="field-source-value"]',
		);
		if (target) return target;
	}
	const field = row.closest('[data-slot="field"]');
	if (!field) return null;
	for (const candidate of field.querySelectorAll<HTMLElement>(FOCUSABLE_IN_FIELD)) {
		if (!row.contains(candidate)) return candidate;
	}
	return null;
}

/**
 * 컨트롤 아래의 한 줄 원문 미리보기 + 끝 단추(`확인` · `바뀜`).
 * 원문 줄이나 `바뀜`을 누르면 왼쪽에 카드가 열려 전문·비교와 `확인`을 보이고, 같은 Field 입력칸을 눌러도 닫히지 않는다.
 */
export function FieldSource({
	state,
	children,
	detail,
	diff,
	open: openProp,
	defaultOpen = false,
	onOpenChange,
	cardSide = "left",
	onConfirm,
	name,
	extra,
	disabled = false,
	labels,
}: FieldSourceProps) {
	const {
		source = "원문",
		confirm = "확인",
		changed = "바뀜",
		changedTitle = "원문이 바뀌었어요",
		close = "닫기",
	} = labels ?? {};
	const host = useOverlayHost();
	const rowRef = useRef<HTMLDivElement>(null);
	const [innerOpen, setInnerOpen] = useState(defaultOpen);
	const open = host.open ?? openProp ?? innerOpen;
	const setOpen = (next: boolean) => {
		if (openProp === undefined) setInnerOpen(next);
		onOpenChange?.(next);
	};
	const confirmAndFocus = () => {
		const fallback = nextFocusAfterConfirm(rowRef.current);
		onConfirm();
		setOpen(false);
		if (fallback) {
			requestAnimationFrame(() => {
				if (fallback.isConnected && (document.activeElement === document.body || document.activeElement === null)) {
					fallback.focus();
				}
			});
		}
	};
	const outdated = state === "outdated";
	const inField = use(FieldMarkId) !== undefined;
	const previewLabel = inField ? (
		<FieldPrimitive.Description
			data-slot="field-source-description"
			render={<span />}
			className="block min-w-0 truncate"
		>
			{children}
		</FieldPrimitive.Description>
	) : (
		<span className="block min-w-0 truncate">{children}</span>
	);
	const previewButton = (
		<ButtonPrimitive
			type="button"
			data-slot="field-source-value"
			aria-expanded={open}
			aria-haspopup="dialog"
			aria-label={name ? `${name} ${source}` : undefined}
			onClick={() => setOpen(!open)}
			className="flex min-h-6 min-w-6 max-w-full cursor-pointer items-center overflow-hidden rounded-mark bg-transparent text-start text-ink-soft text-type-caption outline-none transition-colors hover:text-ink focus-visible:outline-1 focus-visible:outline-focus"
		>
			{previewLabel}
		</ButtonPrimitive>
	);

	return (
		<PopoverPrimitive.Root
			open={open}
			modal={false}
			onOpenChange={(next, details) => {
				// 같은 Field 안(위 입력칸 등)으로 누름·초점이 옮길 때는 원문 카드를 닫지 않는다.
				if (!next && staysInField(rowRef.current, details)) {
					details.cancel();
					return;
				}
				setOpen(next);
			}}
		>
			<div
				ref={rowRef}
				data-slot="field-source"
				data-state={state}
				className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 font-sans"
			>
				<div className="flex min-w-0">{previewButton}</div>
				<div className="flex items-center gap-1">
					{outdated ? (
						<ButtonPrimitive
							type="button"
							data-slot="field-source-changed"
							aria-expanded={open}
							aria-haspopup="dialog"
							aria-label={name ? `${name} ${changed}` : changed}
							onClick={() => setOpen(!open)}
							className={cn(
								"state-layer h-6 cursor-pointer rounded-control bg-transparent px-1.5 font-semibold text-status-changed text-type-caption outline-none focus-visible:outline-1 focus-visible:outline-focus",
								open && "bg-fill",
							)}
						>
							{changed}
						</ButtonPrimitive>
					) : (
						<>
							<ButtonPrimitive
								type="button"
								data-slot="field-source-confirm"
								aria-label={name ? `${name} ${confirm}` : undefined}
								disabled={disabled}
								onClick={confirmAndFocus}
								className={cn(buttonVariants({ variant: "quiet", size: "xs" }), "text-ink")}
							>
								{confirm}
							</ButtonPrimitive>
							{extra}
						</>
					)}
				</div>
			</div>
			<PopoverPrimitive.Portal container={host.container}>
				<PopoverPrimitive.Positioner
					{...POPUP_POSITIONER}
					anchor={rowRef}
					side={cardSide}
					align="start"
					sideOffset={10}
					className="isolate"
				>
					<PopoverPrimitive.Popup
						data-slot="field-source-card"
						data-monti-surface="popover"
						className={`${SOURCE_CARD} data-anchor-hidden:invisible`}
					>
						<SourceCardSections
							name={name}
							status={outdated ? changedTitle : source}
							changed={outdated}
							closeLabel={close}
							onClose={() => setOpen(false)}
							bodySlot="field-source-diff"
							footer={
								<>
									{outdated ? extra : null}
									<Button variant="primary" size="sm" disabled={disabled} onClick={confirmAndFocus}>
										{confirm}
									</Button>
								</>
							}
						>
							{outdated && diff != null ? diff : <SourceCardText>{detail ?? children}</SourceCardText>}
						</SourceCardSections>
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
