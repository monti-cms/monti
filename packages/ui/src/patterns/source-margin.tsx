import { ArrowRightToLine, Ban, Check, Link2, type LucideIcon, RotateCcw, Unlink2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Icon } from "../foundation.ts";
import { cn } from "../lib/utils.ts";
import { EditorButton } from "./editor-button.tsx";
import { type OutdatedCardLabels, OutdatedTrigger } from "./source-margin-card.tsx";

// 원문 칸의 블록 하나(본문 제목도 하나로 센다) 왼쪽 76px 여백 자리. 상태 표시와 단추가 서서 연결, 제외, 원문이 바뀐 곳을 보인다.
// 76px은 24px 단추 셋과 그 사이 2px씩(24 + 2 + 24 + 2 + 24)이 넘치지 않고 서는 폭이다.
// 원문 글은 이 부품 밖(본문 렌더러, `DocumentCanvas`의 제목)에 서고, 이 자리는 그 여백 오버레이와 `titleGutter`에 선다.
// 단추는 모두 눌러도 번역 편집기의 초점과 커서가 그대로 남는다.
// 잇기는 누르고 고르는 방식이다: `연결`을 누르면 이 블록이 잇는 중(`linking`)이 되고, 부르는 쪽이 번역 블록을 고르게 한다.

export type TranslationState = "unseen" | "seen" | "outdated";

export interface SourceMarginLabels extends OutdatedCardLabels {
	/** 묶음 이름(화면 읽기용). */
	unseen: string;
	seen: string;
	outdated: string;
	/** 제외한 블록의 묶음 이름이자 `번역 안 함` 단추 글. */
	excluded: string;
	link: string;
	unlink: string;
	include: string;
	confirm: string;
	/** 잇는 중일 때 `연결` 자리 단추의 이름. 기본 `연결 취소`. */
	linking: string;
	/** 원문을 번역 블록에 그대로 넣는 단추의 이름. 기본 `원문 그대로 넣기`. */
	copy: string;
}

const DEFAULT_LABELS: SourceMarginLabels = {
	unseen: "미확인",
	seen: "확인함",
	outdated: "원문 바뀜",
	excluded: "번역 안 함",
	link: "연결",
	unlink: "연결 끊기",
	include: "제외 해제",
	confirm: "확인",
	linking: "연결 취소",
	copy: "원문 그대로 넣기",
	changed: "바뀜",
	changedTitle: "원문이 바뀌었어요",
	close: "닫기",
};

/**
 * 가리키거나 초점이 들어오면 보이는 것. 이 자리(`group/margin`)를 가리킬 때 드러나고, 짝인 글을 가리킬 때는 부르는 쪽이 `revealed`를 켠다.
 * 숨은 동안에도 초점을 받는다. 손가락 입력(pointer-coarse)에서는 늘 드러나되 비활성 단추는 40%로 서고,
 * 오른쪽 상태 표시는 같은 손가락 조건에서 단추로 바뀐다. 이 여백과 짝인 본문이 맡는 드러남 규칙을 함께 유지한다.
 */
const ON_HOVER =
	"opacity-0 disabled:opacity-0 group-focus-within/margin:opacity-100 group-focus-within/margin:disabled:opacity-40 group-hover/margin:opacity-100 group-hover/margin:disabled:opacity-40 pointer-coarse:opacity-100 pointer-coarse:disabled:opacity-40";
/** `revealed`일 때 숨던 단추의 모습: 가리킬 때와 같다. */
const REVEALED = "disabled:opacity-40";
/** 쉴 때만 보이는 것. 같은 자리의 단추와 바뀐다. */
const AT_REST = "opacity-100 group-focus-within/margin:opacity-0 group-hover/margin:opacity-0 pointer-coarse:opacity-0";
const ICON_BUTTON = "state-layer size-6 rounded-control bg-transparent text-ink-soft hover:text-ink";
/** 잇는 중의 `연결` 단추: 켜진 채 늘 보인다. */
const ICON_BUTTON_ON = "state-layer size-6 rounded-control bg-primary text-on-primary";

export interface SourceMarginProps {
	state: TranslationState;
	/** `seen`일 때 번역하지 않기로 한 블록인지. */
	excluded?: boolean;
	/** 이 블록을 번역 블록과 잇는 중인지. `연결` 자리 단추가 켜진 채(`연결 취소`) 남는다. */
	linking?: boolean;
	/**
	 * 가리키거나 초점이 들어왔을 때처럼 숨은 단추를 드러낸다. 짝인 본문 블록을 가리킬 때 부르는 쪽이 켠다.
	 * 꺼져 있어도 이 자리 자체를 가리키거나 초점이 들어오면(터치 화면은 늘) 드러난다.
	 */
	revealed?: boolean;
	/** `바뀜` 카드가 붙을 원문 글 칸. 없으면 이 자리에 붙는다. */
	anchor?: HTMLElement | null;
	/** 원문이 바뀐 블록의 카드에 보일 비교(SourceDiff나 바뀌기 전 · 후 모습). */
	diff?: ReactNode;
	/** `outdated`의 카드가 열렸는지. 주면 바깥이 정하고, 없으면 `defaultOpen`에서 시작해 스스로 기억한다. */
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** `연결`(잇기 시작)과, 잇는 중의 `연결 취소`. 없으면 `연결`이 꺼진다. */
	onLink?: () => void;
	onExclude?: () => void;
	/** 원문이 바뀐 뒤의 `확인`. 연결도 제외도 없는 블록(본문 제목)에서는 `unseen`의 `확인`이다. */
	onConfirm?: () => void;
	/** 기록 지우기: 연결한 블록은 `연결 끊기`, 제외한 블록은 `제외 해제`. */
	onReset?: () => void;
	/** 원문을 이어진 번역 블록에 그대로 넣는다. 모든 상태의 맨 앞과 `outdated` 카드의 바닥에 선다. 잇는 중에는 숨는다. */
	onCopy?: () => void;
	/** 원문이 바뀐 카드의 바닥에 더 붙는 단추(나중에 AI). */
	extra?: ReactNode;
	labels?: Partial<SourceMarginLabels>;
}

/** 블록의 상태 이름(화면 읽기용). `SourceMargin`은 이름을 달지 않으므로, 감싸는 묶음에 부르는 쪽이 이 이름을 단다. */
export function sourceStateLabel(
	state: TranslationState,
	excluded: boolean,
	labels?: Partial<SourceMarginLabels>,
): string {
	const text = { ...DEFAULT_LABELS, ...labels };
	if (state === "seen") return excluded ? text.excluded : text.seen;
	return state === "outdated" ? text.outdated : text.unseen;
}

/**
 * 원문 블록 왼쪽의 76px 자리: 상태 표시와 단추가 오른쪽 끝에 붙어 선다. 높이는 부르는 쪽 자리를 다 채워(`h-full`),
 * 그 자리의 가운데(원문 글의 첫 줄)에 단추가 선다. 본문 렌더러의 여백 오버레이와
 * `DocumentCanvas`의 `titleGutter`에 선다. 이름(묶음)은 따로 달지 않는다: 부르는 쪽이 `sourceStateLabel`로 단다.
 */
export function SourceMargin({
	state,
	excluded = false,
	linking = false,
	revealed = false,
	anchor,
	diff,
	open,
	defaultOpen = false,
	onOpenChange,
	onLink,
	onExclude,
	onConfirm,
	onReset,
	onCopy,
	extra,
	labels,
}: SourceMarginProps) {
	const text = { ...DEFAULT_LABELS, ...labels };
	const seen = state === "seen";
	const unseen = state === "unseen";
	const [self, setSelf] = useState<HTMLDivElement | null>(null);
	return (
		<div
			ref={setSelf}
			data-slot="source-block-margin"
			className="group/margin flex h-full w-19 items-center justify-end gap-0.5"
		>
			{/* `원문 그대로 넣기`는 늘 맨 앞(왼쪽)에 숨어 서서, 쉴 때의 표시(✓ · ⊘ · `바뀜`)가 오른쪽 끝에 남는다. */}
			{onCopy && !linking ? (
				<BlockAction icon={ArrowRightToLine} label={text.copy} onClick={onCopy} hidden revealed={revealed} />
			) : null}
			{/* `연결`과 `연결 취소`는 같은 자리의 같은 단추다. 바꿔 그리면 누른 단추가 새로 만들어져 초점이 BODY로 빠진다. */}
			{unseen && (linking || onLink || onExclude) ? (
				<BlockAction
					icon={Link2}
					label={linking ? text.linking : text.link}
					onClick={onLink}
					hidden={!linking}
					revealed={revealed}
					on={linking}
					pressed={linking}
				/>
			) : null}
			{unseen && !linking && onExclude ? (
				<BlockAction icon={Ban} label={text.excluded} onClick={onExclude} hidden revealed={revealed} />
			) : null}
			{unseen && !linking && !onLink && !onExclude && onConfirm ? (
				<BlockAction icon={Check} label={text.confirm} onClick={onConfirm} hidden revealed={revealed} />
			) : null}
			{seen ? (
				<RestSwap
					rest={excluded ? Ban : Check}
					icon={excluded ? RotateCcw : Unlink2}
					label={excluded ? text.include : text.unlink}
					onClick={onReset}
					revealed={revealed}
				/>
			) : null}
			{state === "outdated" ? (
				<OutdatedTrigger
					anchor={anchor ?? self}
					diff={diff}
					open={open}
					defaultOpen={defaultOpen}
					onOpenChange={onOpenChange}
					onConfirm={onConfirm}
					onCopy={onCopy}
					extra={extra}
					labels={text}
				/>
			) : null}
		</div>
	);
}

/** 왼쪽 자리의 24px 아이콘 단추. `onClick`이 없으면 꺼진다. `on`이면 켜진 채(`primary`) 늘 보인다. */
function BlockAction({
	icon,
	label,
	onClick,
	hidden = false,
	revealed = false,
	on = false,
	pressed,
}: {
	icon: LucideIcon;
	label: string;
	onClick: (() => void) | undefined;
	/** 가리키거나 초점이 들어올 때만 보이는지. */
	hidden?: boolean;
	/** `hidden`이어도 드러낸다(`SourceMargin`의 `revealed`). */
	revealed?: boolean;
	on?: boolean;
	/** 켜고 끄는 단추(`연결` · `연결 취소`)의 눌림 상태. */
	pressed?: boolean;
}) {
	return (
		<EditorButton
			label={label}
			aria-pressed={pressed}
			disabled={!onClick}
			onClick={onClick}
			look={on ? ICON_BUTTON_ON : cn(ICON_BUTTON, hidden && (revealed ? REVEALED : ON_HOVER))}
		>
			<Icon icon={icon} size="sm" />
		</EditorButton>
	);
}

/**
 * 쉴 때는 흐린 14px 표시(✓ · ⊘)가 서고, 가리키면(또는 `revealed`면) 같은 자리에서 되돌리는 단추로 바뀐다.
 * 단추가 없으면 표시만 남는다.
 */
function RestSwap({
	rest,
	icon,
	label,
	onClick,
	revealed,
}: {
	rest: LucideIcon;
	icon: LucideIcon;
	label: string;
	onClick: (() => void) | undefined;
	revealed: boolean;
}) {
	return (
		<span className="relative flex size-6 items-center justify-center">
			<span
				aria-hidden="true"
				className={cn(
					"pointer-events-none absolute inset-0 flex items-center justify-center text-line-strong transition-opacity duration-150 ease-out motion-reduce:transition-none",
					onClick && (revealed ? "opacity-0" : AT_REST),
				)}
			>
				<Icon icon={rest} size="sm" />
			</span>
			{onClick ? <BlockAction icon={icon} label={label} onClick={onClick} hidden revealed={revealed} /> : null}
		</span>
	);
}
