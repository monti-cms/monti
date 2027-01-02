import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useUiMessages } from "../../lib/i18n.tsx";
import { useOverlayHost } from "../../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../../lib/popup.ts";
import { cn, focusRing } from "../../lib/utils.ts";
import { Button } from "./button.tsx";
import { SOURCE_CARD, SourceCardSections, SourceCardText } from "./source-card.tsx";

// 번역 칸의 원문 상태 단추. 칸 이름 바로 뒤(`Field`의 `source`, `Switch`의 `source`)에 작은 글자 단추로 선다.
// 확인한 칸(`seen`)에는 부르는 쪽이 그리지 않는다. 컨트롤 아래에 원문 값을 미리 보이지 않는다(칸과 같은 모양이 겹치므로).
// `바뀜`(`outdated`)이나 `미확인`(`unseen`)을 누르면 `SourceMargin`의 `바뀜` 카드와 같은 떠 있는 카드가 칸 옆에 열려 비교 · 원문과 `확인`을 보인다.
// 카드는 머리(칸 이름 · 상태 · `×`) | 원문 값이 담긴 `fill` 우물 | 바닥(`extra` · `확인`) 세 구역이다.
// 카드가 열린 채 같은 칸의 입력칸을 눌러 타이핑해도 카드가 닫히지 않는다.

export interface FieldSourceLabels {
	/** `unseen` 카드 제목. 기본 `원문`. 칸 이름(`name`)이 있으면 쓰지 않고 이름만 제목으로 선다. */
	source: string;
	/** 카드의 확인 단추. 기본 `확인`. */
	confirm: string;
	/** 원문이 바뀐 칸의 단추 글자. 기본 `바뀜`. */
	changed: string;
	/** 아직 확인하지 않은 칸의 단추 글자. 기본 `미확인`. */
	unseen: string;
	/** `outdated` 카드 제목. 기본 `원문이 바뀌었어요`. */
	changedTitle: string;
	/** 카드의 `×`. 기본 `닫기`. */
	close: string;
}

export interface FieldSourceProps {
	/** 아직 확인하지 않은 칸(`unseen`)이나 확인한 뒤 원문이 바뀐 칸(`outdated`). */
	state: "unseen" | "outdated";
	/** 지금 원문 값(글 · 칩 · 미디어 이름 등). `detail`이 없으면 `unseen` 카드의 몸에 보인다. */
	children?: ReactNode;
	/**
	 * `unseen` 카드에 보일 펼친 모습(`SourceTags` · `SourceMedia`). 주면 `children` 대신 보인다.
	 * 글(문자열 · 숫자)은 `children`처럼 본 글자로, 그 밖의 것은 제 모양 그대로 우물 안에 선다.
	 */
	detail?: ReactNode;
	/** 원문이 바뀐 칸의 비교(SourceDiff). 주면 `outdated` 카드 안에 보인다. */
	diff?: ReactNode;
	/** 카드가 열렸는지. 주면 바깥이 정하고, 없으면 `defaultOpen`에서 시작해 스스로 기억한다. */
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 카드가 열릴 때 초점을 카드 안으로 옮기는지. 바로 가기처럼 부르는 쪽이 칸에 초점을 줄 때는 `false`. 기본 `true`. */
	initialFocus?: boolean;
	/** 카드가 열리는 쪽. 글 설정 같은 오른쪽 패널에서는 아래 칸을 가리지 않게 `left`(기본)로 연다. */
	cardSide?: "left" | "bottom";
	onConfirm: () => void;
	/** 칸 이름. 단추의 접근성 이름(`요약 바뀜` · `요약 미확인`)과 카드 머리에 붙는다. */
	name?: string;
	/** 카드 바닥의 `확인` 앞에 붙는 단추(나중에 AI). */
	extra?: ReactNode;
	/** 카드의 `확인`을 끈다. */
	disabled?: boolean;
	labels?: Partial<FieldSourceLabels>;
}

/** 카드를 붙이고, 누름 · 초점이 카드를 닫지 않는 범위: 칸(`Field`) 하나나 스위치 한 줄. */
const FIELD_SCOPE = '[data-slot="field"], [data-slot="switch-row"]';
const FOCUSABLE = 'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';
/** 확인 뒤 초점을 받을 칸의 컨트롤. */
const FIELD_CONTROL =
	'input:not([aria-hidden="true"]):not([type="hidden"]), textarea, [role="switch"], [role="combobox"], [contenteditable="true"]';

function fieldScope(trigger: HTMLElement | null): HTMLElement | null {
	return trigger?.closest<HTMLElement>(FIELD_SCOPE) ?? trigger;
}

function staysInField(trigger: HTMLElement | null, details: { reason: string; event: Event }) {
	const container = fieldScope(trigger);
	if (!container) return false;
	if (details.reason === "outside-press") {
		return details.event.target instanceof Node && container.contains(details.event.target);
	}
	if (details.reason === "focus-out" && details.event instanceof FocusEvent) {
		return details.event.relatedTarget instanceof Node && container.contains(details.event.relatedTarget);
	}
	return false;
}

/** 확인 뒤 이 단추가 사라질 때 초점이 BODY로 빠지지 않게 다음(없으면 앞) 원문 단추나 같은 칸의 컨트롤을 찾아 둔다. */
function nextFocusAfterConfirm(trigger: HTMLElement | null): HTMLElement | null {
	if (!trigger) return null;
	const scope =
		trigger.closest('[data-slot="floating-panel-body"], form') ?? trigger.closest(FIELD_SCOPE)?.parentElement;
	if (scope) {
		const triggers = [...scope.querySelectorAll<HTMLElement>('[data-slot="field-source"]')];
		const index = triggers.indexOf(trigger);
		const neighbor = triggers[index + 1] ?? triggers[index - 1];
		if (neighbor && neighbor !== trigger) return neighbor;
	}
	const field = trigger.closest(FIELD_SCOPE);
	if (!field) return null;
	const control = field.querySelector<HTMLElement>(FIELD_CONTROL);
	if (control) return control;
	// 미디어 · 참조 칸처럼 컨트롤이 단추이면 이름 줄 끝의 단추(`추가`)나, 이름 줄(원문 단추 · `거절 | 수락`) 밖의 첫 단추로 간다.
	const labelRow = trigger.closest('[data-slot="field-source-slot"]')?.parentElement;
	for (const candidate of field.querySelectorAll<HTMLElement>(FOCUSABLE)) {
		if (!labelRow?.contains(candidate) || candidate.closest('[data-slot="field-trail"]')) return candidate;
	}
	return null;
}

/**
 * 칸 이름 옆의 원문 상태 단추(`바뀜` · `미확인`). 누르면 칸 옆에 카드가 열려 비교 · 원문과 `확인`을 보이고,
 * 같은 칸의 입력칸을 눌러도 닫히지 않는다.
 */
export function FieldSource({
	state,
	children,
	detail,
	diff,
	open: openProp,
	defaultOpen = false,
	onOpenChange,
	initialFocus = true,
	cardSide = "left",
	onConfirm,
	name,
	extra,
	disabled = false,
	labels,
}: FieldSourceProps) {
	const uiText = useUiMessages();

	const {
		source = uiText.source,
		confirm = uiText.confirm,
		changed = uiText.changed,
		unseen = uiText.unseen,
		changedTitle = uiText.sourceChanged,
		close = uiText.close,
	} = labels ?? {};
	const host = useOverlayHost();
	const triggerRef = useRef<HTMLButtonElement>(null);
	const popupRef = useRef<HTMLDivElement>(null);
	// `확인`으로 닫으며 초점을 다음 자리로 옮겼는지. 그때는 카드가 닫히며 초점을 단추로 되돌리지 않는다.
	const confirmedRef = useRef(false);
	const [innerOpen, setInnerOpen] = useState(defaultOpen);
	const open = host.open ?? openProp ?? innerOpen;
	const setOpen = (next: boolean) => {
		if (next) confirmedRef.current = false;
		if (openProp === undefined) setInnerOpen(next);
		onOpenChange?.(next);
	};
	const confirmAndFocus = () => {
		// 단추는 부르는 쪽이 기록을 마친 뒤(곧바로든, 비동기 저장 뒤든) 사라진다. 사라지기 전에 초점을 다음 자리로 옮겨 둔다.
		const fallback = nextFocusAfterConfirm(triggerRef.current);
		onConfirm();
		setOpen(false);
		fallback?.focus();
		confirmedRef.current = fallback != null && document.activeElement === fallback;
	};
	// 초점이 이 단추나 카드 안에 있는 채로 사라지면 BODY로 빠지지 않게 다음 자리로 옮긴다.
	useLayoutEffect(() => {
		const trigger = triggerRef.current;
		return () => {
			const active = document.activeElement;
			const popup = popupRef.current;
			if (!active || !(trigger?.contains(active) || popup?.contains(active))) return;
			const fallback = nextFocusAfterConfirm(trigger);
			if (fallback?.isConnected && fallback !== trigger) fallback.focus();
		};
	}, []);
	const outdated = state === "outdated";
	const text = outdated ? changed : unseen;
	const body = detail ?? children;
	// 글은 본 글자(SourceCardText)로 감싸고, 칩 · 미디어 미리보기처럼 제 모양이 있는 것은 그대로 둔다.
	const plain = typeof body === "string" || typeof body === "number" || detail == null;

	return (
		<PopoverPrimitive.Root
			open={open}
			modal={false}
			onOpenChange={(next, details) => {
				// 같은 칸 안(입력칸 등)으로 누름 · 초점이 옮길 때는 원문 카드를 닫지 않는다.
				if (!next && staysInField(triggerRef.current, details)) {
					details.cancel();
					return;
				}
				setOpen(next);
			}}
		>
			<ButtonPrimitive
				ref={triggerRef}
				type="button"
				data-slot="field-source"
				data-state={state}
				aria-expanded={open}
				aria-haspopup="dialog"
				aria-label={name ? `${name} ${text}` : text}
				onClick={() => setOpen(!open)}
				className={cn(
					"state-layer relative inline-flex h-5 flex-none cursor-pointer items-center justify-center whitespace-nowrap rounded-mark bg-transparent px-1.5 font-sans text-type-caption outline-none after:absolute after:inset-x-0 after:-inset-y-0.5",
					focusRing,
					outdated ? "font-semibold text-status-changed" : "font-medium text-ink-soft hover:text-ink",
					open && "bg-fill",
					open && !outdated && "text-ink",
				)}
			>
				{text}
			</ButtonPrimitive>
			<PopoverPrimitive.Portal container={host.container}>
				<PopoverPrimitive.Positioner
					{...POPUP_POSITIONER}
					// 단추가 아니라 칸 전체에 붙여, 카드가 칸 이름이나 입력칸을 가리지 않는다.
					anchor={() => fieldScope(triggerRef.current)}
					side={cardSide}
					align="start"
					sideOffset={10}
					className="isolate"
				>
					<PopoverPrimitive.Popup
						ref={popupRef}
						data-slot="field-source-card"
						initialFocus={initialFocus ? undefined : false}
						// 닫힐 때 초점을 단추로 되돌리는 것은 초점이 아직 카드 안(또는 빈 곳)에 있을 때뿐이다.
						// `확인`이 다음 자리로 옮겼거나, 바로 가기 등이 다른 칸으로 옮겼으면 그 자리를 빼앗지 않는다.
						finalFocus={() => {
							const moved = confirmedRef.current;
							confirmedRef.current = false;
							if (moved) return false;
							const active = document.activeElement;
							return active === null || active === document.body || (popupRef.current?.contains(active) ?? false);
						}}
						data-monti-surface="popover"
						className={`${SOURCE_CARD} data-anchor-hidden:invisible`}
					>
						<SourceCardSections
							name={name}
							status={outdated ? changedTitle : name ? undefined : source}
							tone={outdated ? "changed" : "neutral"}
							closeLabel={close}
							onClose={() => setOpen(false)}
							bodySlot="field-source-diff"
							footer={
								<>
									{extra}
									<Button variant="primary" size="sm" disabled={disabled} onClick={confirmAndFocus}>
										{confirm}
									</Button>
								</>
							}
						>
							{outdated && diff != null ? (
								diff
							) : body == null ? null : plain ? (
								<SourceCardText>{body}</SourceCardText>
							) : (
								body
							)}
						</SourceCardSections>
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
