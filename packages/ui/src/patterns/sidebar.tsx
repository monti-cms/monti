import { type LucideIcon, PanelLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

// shadcn/ui(base-nova) sidebar의 짜임. 브랜드 시안(list-brand.html)대로 로고 락업 + 활성 흰 카드(주홍 아이콘) + 바닥 테마 스위치.

export interface SidebarProps {
	/** 사이트 이름 앞에 서는 브랜드 마크(예: `MontiEyes`). */
	brand?: ReactNode;
	siteName: ReactNode;
	/** 접기 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onToggle?: () => void;
	toggleLabel?: string;
	/** SidebarGroup들. */
	children: ReactNode;
	/** 맨 아래 칸(휴지통 · 설정 · 테마 고르기). */
	footer?: ReactNode;
}

/** 관리 화면 왼쪽의 고정 패널(깊이 단계 0): 머리(로고·사이트 이름·접기), 묶음별 항목, 바닥 칸. */
export function Sidebar({ brand, siteName, onToggle, toggleLabel = "사이드바 접기", children, footer }: SidebarProps) {
	return (
		<aside
			data-slot="sidebar"
			data-monti-level="0"
			className="flex h-full w-56 flex-none flex-col gap-4 bg-surface-0 px-3 pt-4 pb-3 font-sans text-ink"
		>
			<div data-slot="sidebar-header" className="flex items-center gap-2.5 ps-2">
				{brand ? <span className="flex flex-none items-center">{brand}</span> : null}
				<strong className="min-w-0 flex-1 truncate text-type-heading-lg">{siteName}</strong>
				{onToggle ? (
					<Button variant="quiet" size="sm" iconOnly aria-label={toggleLabel} onClick={onToggle}>
						<Icon icon={PanelLeft} />
					</Button>
				) : null}
			</div>
			{/* 스크롤 칸이 항목 밖 초점 고리를 자르지 않게 안쪽 여백을 둔다. */}
			<nav data-slot="sidebar-content" className="-m-1 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-1">
				{children}
			</nav>
			{footer ? (
				<div data-slot="sidebar-footer" className="flex flex-col gap-1.5">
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
				<div data-slot="sidebar-group-label" className="px-3 pb-1.5 text-muted text-type-caption">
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
	/** 폴더 트리 깊이. 0은 맨 위 항목(40px), 1·2는 그 아래 폴더(32px). */
	depth?: 0 | 1 | 2;
	count?: number;
	/** 지금 보고 있는 항목. */
	active?: boolean;
	onClick?: () => void;
}

/**
 * 사이드바 항목. 지금 보는 항목은 흰 카드(`bg-surface-1`) 위에 1px 테두리·그림자와 주홍 아이콘으로 선다.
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
				className={`flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg border border-transparent bg-transparent px-2.5 text-start font-medium font-sans text-label text-type-menu outline-none transition-colors not-data-active:hover:bg-hover not-data-active:hover:text-ink data-[depth=1]:h-7 data-[depth=2]:h-7 data-active:border-border data-active:bg-surface-1 data-[depth=1]:ps-8 data-[depth=2]:ps-11 data-active:font-semibold data-active:text-ink data-active:shadow-1 data-active:[&_svg]:text-brand-eye ${focusRing}`}
			>
				{leading ? (
					<span aria-hidden="true" className="flex size-4 flex-none items-center justify-center">
						{leading}
					</span>
				) : icon ? (
					<Icon icon={icon} size="sm" />
				) : null}
				<span className="min-w-0 flex-1 truncate">{children}</span>
				{count === undefined ? null : (
					<span data-slot="sidebar-menu-badge" className="font-medium text-muted text-type-caption tabular-nums">
						{count}
					</span>
				)}
			</button>
		</li>
	);
}
