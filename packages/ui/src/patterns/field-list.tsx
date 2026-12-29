import { ChevronDown, ChevronRight, GripVertical } from "lucide-react";
import { type ComponentProps, type ReactNode, useId } from "react";
import { Badge, Icon, Tooltip } from "../foundation.ts";
import { cn, focusRing } from "../lib/utils.ts";

// 컬렉션의 필드 줄들. 상자는 감싼 칸의 왼쪽 선에, 글자는 13px(테두리 1 + 12) 안에 선다. 펼칠 수 있는 줄이 있는 목록에서는
// 줄마다 맨 앞에 펼침 화살표 자리를 두어 이름이 모두 37px에 선다. 분기와 하위 필드는 거기서 24px씩 들어간다(37 → 61 → 85px).
// 손잡이는 상자 왼쪽 24px 여백에 선다.

const REVEALED =
	"opacity-0 group-focus-within/field-row:opacity-100 group-hover/field-row:opacity-100 group-has-data-popup-open/field-row:opacity-100 [@media(hover:none)]:opacity-100";

/** 끌어 놓을 자리. 이 항목의 앞이나 뒤에 2px 선이 선다. */
export type DropEdge = "before" | "after";

/** 끌어 놓을 자리를 알리는 선. 담은 항목이 `relative`여야 한다. */
export function DropMark({ edge }: { edge: DropEdge }) {
	return (
		<span
			data-slot="drop-mark"
			data-edge={edge}
			aria-hidden="true"
			className="pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-primary data-[edge=before]:-top-px data-[edge=after]:-bottom-px"
		/>
	);
}

/** 필드 줄들을 쌓는 목록. */
export function FieldList({ children }: { children: ReactNode }) {
	return (
		<ul data-slot="field-list" className="@container m-0 flex list-none flex-col p-0 font-sans">
			{children}
		</ul>
	);
}

export interface FieldListItemProps extends Omit<ComponentProps<"li">, "className" | "style"> {
	/** 끌어 옮기는 동안 흐려진다. */
	dragging?: boolean;
	/** 끌어 온 것이 놓일 자리. */
	drop?: DropEdge;
}

/** 필드 하나의 자리: `FieldRow`와, 조건부 필드를 펼쳤으면 그 아래 `FieldBranches`. `ref`로 끌어 놓을 상자를 잰다. */
export function FieldListItem({ dragging = false, drop, children, ...rest }: FieldListItemProps) {
	return (
		<li
			{...rest}
			data-slot="field-list-item"
			data-dragging={dragging || undefined}
			className="relative flex flex-col data-dragging:opacity-40"
		>
			{children}
			{drop ? <DropMark edge={drop} /> : null}
		</li>
	);
}

export interface FieldRowProps {
	name: string;
	/** 코드에서 쓰는 키(`cover_image`). 이름 뒤에 흐린 고정폭 글자로 서고, 자리가 모자라면 이름보다 먼저 줄고 목록이 384px보다 좁으면 숨는다. */
	fieldKey?: string;
	/** 종류 이름(`텍스트`). 오른쪽 끝에 흐리게 선다. */
	type: string;
	/** 꼭 채워야 하는 필드면 그 말(`필수`). */
	required?: string;
	/** 줄 전체를 덮는 버튼의 이름(`제목, 텍스트, 필수`). */
	label: string;
	/** 오른쪽 패널에 열려 있는 필드. */
	current?: boolean;
	/** 고른 바탕만 칠한다. 접힌 조건부 필드 안의 하위 필드가 열려 있을 때 쓴다. */
	selected?: boolean;
	onOpen: () => void;
	/** 왼쪽 여백에 서는 `RowGrip`. 가리키거나 초점이 오면 나타난다. */
	grip?: ReactNode;
	/** 이름 바로 뒤에 서는 `Badge`의 말(`글 제목`)과, 가리키면 뜨는 이유. 눌러도 필드가 열리고 따로 초점을 받지 않는다. */
	badge?: { label: string; hint: string };
	/** 조건부 필드의 `FieldBranchToggle`. 줄 맨 앞에 선다. */
	toggle?: ReactNode;
	/** 같은 목록에 펼칠 수 있는 줄이 있으면 참. `toggle`이 없는 줄도 그 자리를 비워 이름이 한 선에 선다. */
	alignToggle?: boolean;
	/** 이름 뒤에 흐리게 붙는 말(`분기 3`). */
	note?: string;
	/** `…` 메뉴. 가리키거나 초점이 오면 나타나고, 열려 있는 동안 남는다. */
	menu?: ReactNode;
}

/** 필드 한 줄(40px). 이름 · 필수 · 종류만 보이고, 어디를 눌러도 필드가 열린다. */
export function FieldRow(props: FieldRowProps) {
	const { name, fieldKey, type, required, label, current = false, selected = current, onOpen } = props;
	const { grip, badge, toggle, alignToggle = false, note, menu } = props;
	const openId = useId();
	return (
		<div
			data-slot="field-row"
			data-selected={selected || undefined}
			className="group/field-row state-layer relative flex h-10 items-center gap-2 whitespace-nowrap rounded-control border border-transparent px-3 text-ink text-type-control not-data-selected:has-data-popup-open:bg-fill data-selected:bg-selected"
		>
			<button
				id={openId}
				type="button"
				data-slot="field-row-open"
				aria-label={label}
				aria-description={badge && `${badge.label}. ${badge.hint}`}
				aria-current={current || undefined}
				onClick={onOpen}
				className={cn(
					"absolute -inset-px cursor-pointer rounded-control border-0 bg-transparent outline-none",
					focusRing,
				)}
			/>
			{grip ? <span className={cn("absolute end-full me-px flex", REVEALED)}>{grip}</span> : null}
			{toggle || alignToggle ? (
				<span data-slot="field-row-toggle" className="relative -ms-2 -me-1 flex w-7 flex-none">
					{toggle}
				</span>
			) : null}
			<span className="pointer-events-none relative flex min-w-0 flex-1 items-center gap-1">
				<span aria-hidden="true" className="min-w-0 truncate font-medium">
					{name}
				</span>
				{fieldKey ? (
					<span
						data-slot="field-row-key"
						aria-hidden="true"
						className="mx-1 @max-sm:hidden min-w-0 shrink-999 truncate font-mono text-ink-soft text-type-label"
					>
						{fieldKey}
					</span>
				) : null}
				{badge ? (
					// 줄을 덮는 버튼의 `label`이라, 누르면 그 버튼이 눌리고 초점도 거기로 간다.
					<Tooltip label={badge.hint}>
						<label
							htmlFor={openId}
							data-slot="field-row-badge"
							className="pointer-events-auto flex flex-none cursor-pointer"
						>
							<Badge>{badge.label}</Badge>
						</label>
					</Tooltip>
				) : null}
				{note ? (
					<span
						data-slot="field-row-note"
						aria-hidden="true"
						className="mx-1 flex-none font-normal text-ink-soft text-type-label tabular-nums"
					>
						{note}
					</span>
				) : null}
			</span>
			{menu ? <span className={cn("relative flex flex-none", REVEALED)}>{menu}</span> : null}
			<span
				aria-hidden="true"
				className="pointer-events-none relative me-1 min-w-5.5 flex-none font-normal text-type-label"
			>
				{required}
			</span>
			<span
				aria-hidden="true"
				className="pointer-events-none relative min-w-9 flex-none text-end font-normal text-ink-soft"
			>
				{type}
			</span>
		</div>
	);
}

export interface FieldBranchToggleProps {
	expanded: boolean;
	/** 버튼의 이름(`히어로 분기 3개 펼치기`). */
	label: string;
	onClick: () => void;
}

/** 조건부 필드의 분기를 펼치고 접는 화살표(28px 네모). */
export function FieldBranchToggle({ expanded, label, onClick }: FieldBranchToggleProps) {
	return (
		<button
			type="button"
			data-slot="field-branch-toggle"
			aria-expanded={expanded}
			aria-label={label}
			onClick={onClick}
			className={cn(
				"flex size-7 flex-none cursor-pointer items-center justify-center rounded-control border-0 bg-transparent p-0 text-ink-soft outline-none transition-colors hover:bg-fill-hover hover:text-ink motion-reduce:transition-none",
				focusRing,
			)}
		>
			<Icon icon={expanded ? ChevronDown : ChevronRight} size="sm" />
		</button>
	);
}

/** 펼친 조건부 필드의 분기들. 펼침 화살표 아래로 2px 둥근 세로선이 서서 어느 필드에 딸렸는지 잇는다. */
export function FieldBranches({ children }: { children: ReactNode }) {
	return (
		<ul
			data-slot="field-branches"
			className="relative m-0 mt-1 mb-4 flex list-none flex-col gap-3 border-transparent border-s p-0 ps-9 before:absolute before:inset-y-1 before:start-4.25 before:w-0.5 before:rounded-full before:bg-tonal"
		>
			{children}
		</ul>
	);
}

export interface FieldBranchProps {
	/** 분기 이름(`영상`). 조건으로 읽히게 앞뒤 말(`일 때`)은 `before` · `after`로 준다. */
	name: string;
	before?: string;
	after?: string;
	/** 이름 뒤에 서는 `+ 하위 필드 추가`나 `비어 있음`. */
	action?: ReactNode;
	/** 하위 필드의 `FieldListItem`들. */
	children?: ReactNode;
}

/** 분기 하나: `영상일 때` 머리와 그 하위 필드들. */
export function FieldBranch({ name, before, after, action, children }: FieldBranchProps) {
	return (
		<li data-slot="field-branch" className="flex flex-col">
			<div className="flex h-8 items-center gap-2 border-transparent border-e @max-sm:ps-4 ps-6 pe-3">
				<h3
					aria-label={`${before ?? ""}${name}${after ?? ""}`}
					className="m-0 flex min-w-0 whitespace-pre font-medium text-ink-soft text-type-control"
				>
					{before}
					<b className="min-w-0 truncate font-bold text-ink">{name}</b>
					{after}
				</h3>
				{action}
			</div>
			<div className="@max-sm:ps-5 ps-9">
				<ul className="m-0 -ms-px flex list-none flex-col p-0">{children}</ul>
			</div>
		</li>
	);
}

export interface RowGripProps extends Omit<ComponentProps<"button">, "className" | "style" | "type" | "aria-label"> {
	/** 손잡이의 이름(`제목 순서 바꾸기`). */
	label: string;
	/** `gutter`(기본)는 줄 왼쪽 여백의 24px 칸, `inline`은 이름 바로 앞의 좁은 칸이다. 누르는 곳은 둘 다 24px 이상이다. */
	place?: "gutter" | "inline";
}

/** 끌어서 차례를 바꾸는 손잡이. `ref`와 버튼 속성을 그대로 넘겨 끌어 옮기기(`@dnd-kit`)의 손잡이로 쓴다. */
export function RowGrip({ label, place = "gutter", ...rest }: RowGripProps) {
	return (
		<Tooltip label={label}>
			<button
				{...rest}
				type="button"
				data-slot="row-grip"
				aria-label={label}
				className={cn(
					"relative flex h-6 flex-none cursor-grab touch-none items-center justify-center border-0 bg-transparent p-0 text-ink-soft outline-none transition-colors hover:text-ink active:cursor-grabbing motion-reduce:transition-none",
					focusRing,
					place === "gutter"
						? "w-6 rounded-control"
						: "w-2.5 rounded-mark after:absolute after:-inset-x-2 after:-inset-y-0.5",
				)}
			>
				<Icon icon={GripVertical} size="sm" />
			</button>
		</Tooltip>
	);
}
