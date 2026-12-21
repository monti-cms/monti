import { ChevronDown, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button, Icon, Menu, MenuItem } from "../foundation.ts";
import { countLabel } from "../lib/translation.ts";
import { focusRing } from "../lib/utils.ts";

// Linear의 아래 도구 줄처럼 흰 판 밖 회색 틀 위에 서는 40px 줄. 왼쪽은 지금 화면의 쪽 정보,
// 오른쪽은 플러그인 상태와 맨 끝 Monti 버튼. 항목은 32px.

export interface StatusBarProps {
	/** 왼쪽 묶음: 지금 화면의 언어 메뉴와 쪽 정보(`Pager`). */
	start?: ReactNode;
	/** 오른쪽 묶음: 팝업을 여는 상태 줄 단추들(`StatusBarButton`). */
	plugins?: ReactNode;
	/** 오른쪽 끝: `MontiLauncher`. */
	assistant?: ReactNode;
}

/** 흰 판 아래 틀 위 상태 줄. 왼쪽 언어 · 쪽 정보, 오른쪽 상태 줄 단추 · 세로 구분선 · Monti 버튼. */
export function StatusBar({ start, plugins, assistant }: StatusBarProps) {
	return (
		<div
			data-slot="status-bar"
			className="flex h-10 flex-none items-center justify-between gap-4 text-ink-soft text-type-label"
		>
			<div data-slot="status-bar-start" className="flex min-w-0 items-center gap-1 tabular-nums">
				{start}
			</div>
			<div data-slot="status-bar-end" className="flex min-w-0 items-center gap-1">
				{plugins}
				{plugins && assistant ? <span aria-hidden="true" className="mx-1 h-4 w-px flex-none bg-line" /> : null}
				{assistant}
			</div>
		</div>
	);
}

export interface PagerProps<TSize extends number> {
	page: number;
	totalPages: number;
	previousLabel: string;
	nextLabel: string;
	onPageChange: (nextPage: number) => void;
	/** 한 쪽에 보일 수. */
	pageSize: TSize;
	pageSizes: readonly TSize[];
	/** 쪽당 개수 메뉴 버튼의 이름. */
	pageSizeLabel: string;
	/** 쪽당 개수를 글로(`25개씩`). */
	formatPageSize: (size: TSize) => string;
	onPageSizeChange: (nextSize: TSize) => void;
	/** 버튼 높이. 기본 `md`(32px, 상태 줄), `sm`(28px)은 미디어 고르기 창의 버튼 줄처럼 막대 안 자리. */
	size?: "sm" | "md";
}

/** 상태 줄 왼쪽의 쪽 이동(`‹ 1 / 6 ›`)과 쪽당 개수 메뉴. 한 쪽뿐이거나 비어 있어도 `‹ 1 / 1 ›`이 꺼진 채 서서 자리가 바뀌지 않는다. */
export function Pager<TSize extends number>({
	page,
	totalPages,
	previousLabel,
	nextLabel,
	onPageChange,
	pageSize,
	pageSizes,
	pageSizeLabel,
	formatPageSize,
	onPageSizeChange,
	size = "md",
}: PagerProps<TSize>) {
	return (
		// 글자 모양을 스스로 정한다. 상태 줄 밖(미디어 고르기 창의 버튼 줄)에서도 같은 모습이다.
		<div data-slot="pager" className="flex items-center gap-1 text-ink-soft text-type-label tabular-nums">
			<Button
				variant="quiet"
				size={size}
				iconOnly
				disabled={page <= 1}
				aria-label={previousLabel}
				onClick={() => onPageChange(page - 1)}
			>
				<Icon icon={ChevronLeft} size="sm" />
			</Button>
			<span className="min-w-12 text-center">
				{page} / {totalPages}
			</span>
			<Button
				variant="quiet"
				size={size}
				iconOnly
				disabled={page >= totalPages}
				aria-label={nextLabel}
				onClick={() => onPageChange(page + 1)}
			>
				<Icon icon={ChevronRight} size="sm" />
			</Button>
			<Menu
				trigger={
					<Button variant="quiet" size={size} aria-label={`${pageSizeLabel} ${formatPageSize(pageSize)}`}>
						<span>{formatPageSize(pageSize)}</span>
						<Icon icon={ChevronDown} size="sm" />
					</Button>
				}
			>
				{pageSizes.map((size) => (
					<MenuItem key={size} onClick={() => onPageSizeChange(size)}>
						{formatPageSize(size)}
					</MenuItem>
				))}
			</Menu>
		</div>
	);
}

const BADGE_TONE = {
	neutral: "bg-fill group-data-active/status-btn:bg-block text-ink",
	warning: "bg-fill group-data-active/status-btn:bg-block text-status-changed",
} as const;

export interface StatusBarButtonProps extends Omit<ComponentProps<"button">, "className" | "style" | "type"> {
	/** 이름 앞 14px 아이콘. */
	icon?: LucideIcon;
	/** 줄바꿈 없는 이름. 없으면 `children`을 쓴다. */
	label?: ReactNode;
	/** 이름 뒤 개수 배지. 0이나 없으면 서지 않고, 99를 넘으면 `99+`다. */
	badgeCount?: number;
	/** 배지 결. `neutral`(기본)은 흐린 면에 진한 글자, `warning`은 같은 면에 원문 바뀜 색 글자다. */
	badgeTone?: keyof typeof BADGE_TONE;
	/** 이 단추가 연 팝업이 열려 있으면 고른 회색 바탕으로 서고 `aria-pressed`로 알린다. */
	active?: boolean;
	/** 끌어 옮기는 동안 자리만 흐리게 남긴다. */
	dragging?: boolean;
}

/**
 * 상태 줄 오른쪽의 팝업 여는 단추. `MontiLauncher`와 같은 32px 투명 바탕 단추에 아이콘 · 이름 · 개수 배지가 나란히 선다.
 * `ref`와 단추 속성을 그대로 넘겨 끌어 옮기기(`@dnd-kit`)의 손잡이로도 쓴다.
 */
export function StatusBarButton({
	icon,
	label,
	badgeCount,
	badgeTone = "neutral",
	active = false,
	dragging = false,
	children,
	...rest
}: StatusBarButtonProps) {
	const count = badgeCount !== undefined && badgeCount > 0 ? badgeCount : undefined;
	return (
		<button
			{...rest}
			type="button"
			data-slot="status-bar-button"
			data-active={active || undefined}
			data-dragging={dragging || undefined}
			aria-pressed={active}
			className={`group/status-btn state-layer inline-flex h-8 flex-none cursor-pointer items-center gap-1.5 rounded-control border-0 bg-transparent px-2 font-sans font-semibold text-ink text-type-label outline-none data-active:bg-selected data-dragging:opacity-40 ${focusRing}`}
		>
			{icon ? <Icon icon={icon} size="sm" soft /> : null}
			<span className="whitespace-nowrap">{label ?? children}</span>
			{count === undefined ? null : (
				<span
					data-slot="status-bar-button-badge"
					data-tone={badgeTone}
					className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-semibold text-type-caption tabular-nums leading-none ${BADGE_TONE[badgeTone]}`}
				>
					{countLabel(count)}
				</span>
			)}
		</button>
	);
}
