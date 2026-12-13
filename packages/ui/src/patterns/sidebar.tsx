import { type LucideIcon, PanelLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

// shadcn/ui(base-nova) sidebar의 짜임(SidebarHeader · SidebarContent · SidebarGroup · SidebarMenu · SidebarMenuButton · SidebarFooter).
// 접고 펴는 상태와 모바일 서랍은 두지 않는다: 접기 버튼의 일은 쓰는 쪽이 정한다.

export interface SidebarProps {
	siteName: ReactNode;
	/** 접기 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onToggle?: () => void;
	toggleLabel?: string;
	/** SidebarGroup들. 마지막 묶음은 아래로 붙는다. */
	children: ReactNode;
	/** 맨 아래 칸(테마 고르기). */
	footer?: ReactNode;
}

/** 관리 화면 왼쪽의 고정 패널(깊이 단계 0): 머리(사이트 이름·접기), 묶음별 항목, 바닥 칸. */
export function Sidebar({ siteName, onToggle, toggleLabel = "사이드바 접기", children, footer }: SidebarProps) {
	return (
		<aside
			data-slot="sidebar"
			data-monti-level="0"
			className="flex h-full w-60 flex-none flex-col gap-5 bg-surface-0 p-3 font-sans text-ink"
		>
			<div data-slot="sidebar-header" className="flex items-center gap-2 ps-2">
				<strong className="min-w-0 flex-1 truncate font-semibold text-type-body">{siteName}</strong>
				{onToggle ? (
					<Button variant="quiet" iconOnly aria-label={toggleLabel} onClick={onToggle}>
						<Icon icon={PanelLeft} />
					</Button>
				) : null}
			</div>
			{/* 스크롤 칸이 항목 밖 초점 고리(2px 띄움)를 자르지 않게 안쪽 여백을 둔다. */}
			<nav data-slot="sidebar-content" className="-m-1 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-1">
				{children}
			</nav>
			{footer ? (
				<div data-slot="sidebar-footer" className="flex flex-col">
					{footer}
				</div>
			) : null}
		</aside>
	);
}

export interface SidebarGroupProps {
	/** 묶음 머리말. 없으면 라벨 없이 항목만 쌓는다. */
	label?: ReactNode;
	/** SidebarItem들. */
	children: ReactNode;
}

/** 항목 묶음. 라벨이 있으면 위에 붙이고 위에서부터 차례로 쌓인다. */
export function SidebarGroup({ label, children }: SidebarGroupProps) {
	return (
		<div data-slot="sidebar-group" className="flex flex-col">
			{label ? (
				<div data-slot="sidebar-group-label" className="px-2 pb-1.5 text-label text-type-label">
					{label}
				</div>
			) : null}
			<ul data-slot="sidebar-menu" className="m-0 flex list-none flex-col gap-0.5 p-0">
				{children}
			</ul>
		</div>
	);
}

export interface SidebarItemProps {
	children: ReactNode;
	icon?: LucideIcon;
	/** 아이콘 대신 넣을 앞쪽 요소(Monti 눈 마크 등). */
	leading?: ReactNode;
	/** 폴더 트리 깊이. 0은 맨 위 항목(36px), 1·2는 그 아래 폴더(32px)이고 글자가 위 항목 글자와 줄을 맞춰 들여 쓴다. */
	depth?: 0 | 1 | 2;
	count?: number;
	/** 지금 보고 있는 항목. */
	active?: boolean;
	onClick?: () => void;
}

/**
 * 사이드바 항목. 지금 보는 항목은 밝은 테마와 어두운 테마 모두 옅은 다홍 알약(primary-soft) 위에 다홍 글자로 선다.
 * 다른 항목은 가리키면 hover 채움으로 한 단계 짙어진다.
 */
export function SidebarItem({ children, icon, leading, depth = 0, count, active, onClick }: SidebarItemProps) {
	return (
		<li data-slot="sidebar-menu-item" className="flex">
			<button
				type="button"
				data-slot="sidebar-menu-button"
				data-depth={depth}
				data-active={active || undefined}
				aria-current={active ? "page" : undefined}
				onClick={onClick}
				className={`flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-md border border-transparent bg-transparent ps-2.5 pe-2.5 text-start font-sans text-label text-type-menu outline-none not-data-active:hover:bg-hover not-data-active:hover:text-ink data-[depth=1]:h-7.5 data-[depth=2]:h-7.5 data-active:border-transparent data-active:bg-primary-soft data-[depth=1]:ps-9 data-[depth=2]:ps-12.5 data-active:font-semibold data-active:text-primary-soft-ink data-active:shadow-none ${focusRing}`}
			>
				{leading ? (
					<span aria-hidden="true" className="flex size-4 flex-none items-center justify-center">
						{leading}
					</span>
				) : icon ? (
					<Icon icon={icon} />
				) : null}
				<span className="min-w-0 flex-1 truncate">{children}</span>
				{count === undefined ? null : (
					<span data-slot="sidebar-menu-badge" className="text-type-caption tabular-nums">
						{count}
					</span>
				)}
			</button>
		</li>
	);
}
