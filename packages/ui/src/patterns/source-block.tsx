import { Ban, Check, Link2, type LucideIcon, RotateCcw, Unlink2 } from "lucide-react";
import { type ReactNode, type Ref, useState } from "react";
import { Icon } from "../foundation.ts";
import { cn } from "../lib/utils.ts";
import { EditorButton } from "./editor-button.tsx";
import { type OutdatedCardLabels, OutdatedTrigger } from "./source-block-card.tsx";

// 원문 칸의 말단 블록 하나(본문 제목도 하나로 센다). 상태, 연결, 제외, 원문이 바뀐 곳을 보인다.
// 두 칸이다: 왼쪽 52px 자리에 상태 표시와 단추가 서고, 오른쪽에는 원문 글만 선다. 글 칸에는 막대도 아래 줄도 없다.
// 단추는 모두 눌러도 번역 편집기의 초점과 커서가 그대로 남는다.

export type TranslationState = "unseen" | "seen" | "outdated";

export interface SourceBlockLabels extends OutdatedCardLabels {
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
	relink: string;
}

export interface SourceBlockProps {
	state: TranslationState;
	/** `seen`일 때 번역하지 않기로 한 블록인지. */
	excluded?: boolean;
	/** `outdated`의 까닭. 부르는 쪽이 구한다(연결한 번역 블록이 지워졌으면 `missing`). 기본 `changed`. */
	reason?: "changed" | "missing";
	/** 커서가 있는 번역 블록과 이어진 원문이면 글 칸에 옅은 면을 깐다. */
	active?: boolean;
	/** 지금 원문 내용. */
	children: ReactNode;
	/** 원문이 바뀐 블록의 카드에 보일 비교(SourceDiff나 바뀌기 전 · 후 모습). */
	diff?: ReactNode;
	/** `outdated`의 카드가 열렸는지. 주면 바깥이 정하고, 없으면 `defaultOpen`에서 시작해 스스로 기억한다. */
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 이을 번역 블록이 정해져 있을 때만 준다. 없으면 `연결` · `다시 연결`이 꺼진다. */
	onLink?: () => void;
	/** 이을 번역 블록의 앞 글. `연결` 단추의 이름과 말풍선에 붙는다. */
	linkTarget?: string;
	onExclude?: () => void;
	/** 원문이 바뀐 뒤의 `확인`. 연결도 제외도 없는 블록(본문 제목)에서는 `unseen`의 `확인`이다. */
	onConfirm?: () => void;
	/** 기록 지우기: 연결한 블록은 `연결 끊기`, 제외한 블록은 `제외 해제`. */
	onReset?: () => void;
	/** 원문이 바뀐 카드의 바닥에 더 붙는 단추(나중에 AI). */
	extra?: ReactNode;
	labels?: Partial<SourceBlockLabels>;
	ref?: Ref<HTMLFieldSetElement>;
}

const DEFAULT_LABELS: SourceBlockLabels = {
	unseen: "미확인",
	seen: "확인함",
	outdated: "원문 바뀜",
	excluded: "번역 안 함",
	link: "연결",
	unlink: "연결 끊기",
	include: "제외 해제",
	confirm: "확인",
	relink: "다시 연결",
	changed: "바뀜",
	missing: "삭제됨",
	changedTitle: "원문이 바뀌었어요",
	missingTitle: "연결했던 번역이 삭제되었어요",
	close: "닫기",
};

/** 가리키거나 초점이 들어오면 보이는 것. 숨은 동안에도 초점을 받고, 터치 화면에서는 늘 보인다. */
const ON_HOVER =
	"opacity-0 disabled:opacity-0 group-focus-within/source:opacity-100 group-focus-within/source:disabled:opacity-40 group-hover/source:opacity-100 group-hover/source:disabled:opacity-40 pointer-coarse:opacity-100 pointer-coarse:disabled:opacity-40";
/** 쉴 때만 보이는 것. 같은 자리의 단추와 바뀐다. */
const AT_REST = "opacity-100 group-focus-within/source:opacity-0 group-hover/source:opacity-0 pointer-coarse:opacity-0";
const ICON_BUTTON = "state-layer size-6 rounded-control bg-transparent text-ink-soft hover:text-ink";

export function SourceBlock({
	state,
	excluded = false,
	reason = "changed",
	active = false,
	children,
	diff,
	open,
	defaultOpen = false,
	onOpenChange,
	onLink,
	linkTarget,
	onExclude,
	onConfirm,
	onReset,
	extra,
	labels,
	ref,
}: SourceBlockProps) {
	const text = { ...DEFAULT_LABELS, ...labels };
	const seen = state === "seen";
	const name = seen ? (excluded ? text.excluded : text.seen) : state === "outdated" ? text.outdated : text.unseen;
	const linkLabel = linkTarget ? `${text.link}: ${linkTarget}` : text.link;
	const [prose, setProse] = useState<HTMLDivElement | null>(null);
	return (
		<fieldset
			ref={ref}
			aria-label={name}
			data-slot="source-block"
			data-state={state}
			data-excluded={(seen && excluded) || undefined}
			data-active={active || undefined}
			className="group/source m-0 grid min-w-0 grid-cols-[3.25rem_minmax(0,1fr)] items-start gap-x-3 border-0 p-0"
		>
			{/* 글 칸의 안쪽 여백(6px) 아래 첫 줄(22px)에 맞춰 선다. */}
			<div data-slot="source-block-margin" className="flex h-8.5 items-center justify-end gap-0.5">
				{state === "unseen" ? (
					onLink || onExclude ? (
						<>
							<BlockAction icon={Link2} label={linkLabel} onClick={onLink} hidden />
							{onExclude ? <BlockAction icon={Ban} label={text.excluded} onClick={onExclude} hidden /> : null}
						</>
					) : onConfirm ? (
						<BlockAction icon={Check} label={text.confirm} onClick={onConfirm} hidden />
					) : null
				) : null}
				{seen ? (
					<RestSwap
						rest={excluded ? Ban : Check}
						icon={excluded ? RotateCcw : Unlink2}
						label={excluded ? text.include : text.unlink}
						onClick={onReset}
					/>
				) : null}
				{state === "outdated" ? (
					<OutdatedTrigger
						reason={reason}
						anchor={prose}
						diff={diff}
						open={open}
						defaultOpen={defaultOpen}
						onOpenChange={onOpenChange}
						onConfirm={onConfirm}
						onLink={onLink}
						linkTarget={linkTarget}
						onExclude={onExclude}
						extra={extra}
						labels={text}
					/>
				) : null}
			</div>
			<div
				ref={setProse}
				data-slot="source-block-content"
				className={cn(
					"min-w-0 break-words rounded-control px-2.5 py-1.5 text-type-body transition-colors duration-150 ease-out motion-reduce:transition-none",
					active && "bg-fill",
					seen && !active ? "text-ink-soft" : "text-ink",
					seen && excluded && "text-ink-soft opacity-45",
				)}
			>
				{children}
			</div>
		</fieldset>
	);
}

/** 왼쪽 자리의 24px 아이콘 단추. `onClick`이 없으면 꺼진다. */
function BlockAction({
	icon,
	label,
	onClick,
	hidden = false,
}: {
	icon: LucideIcon;
	label: string;
	onClick: (() => void) | undefined;
	hidden?: boolean;
}) {
	return (
		<EditorButton label={label} disabled={!onClick} onClick={onClick} look={cn(ICON_BUTTON, hidden && ON_HOVER)}>
			<Icon icon={icon} size="sm" />
		</EditorButton>
	);
}

/** 쉴 때는 흐린 14px 표시(✓ · ⊘)가 서고, 가리키면 같은 자리에서 되돌리는 단추로 바뀐다. 단추가 없으면 표시만 남는다. */
function RestSwap({
	rest,
	icon,
	label,
	onClick,
}: {
	rest: LucideIcon;
	icon: LucideIcon;
	label: string;
	onClick: (() => void) | undefined;
}) {
	return (
		<span className="relative flex size-6 items-center justify-center">
			<span
				aria-hidden="true"
				className={cn(
					"pointer-events-none absolute inset-0 flex items-center justify-center text-line-strong transition-opacity duration-150 ease-out motion-reduce:transition-none",
					onClick && AT_REST,
				)}
			>
				<Icon icon={rest} size="sm" />
			</span>
			{onClick ? <BlockAction icon={icon} label={label} onClick={onClick} hidden /> : null}
		</span>
	);
}
