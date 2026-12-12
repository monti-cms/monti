import { Button, Icon, MontiLogo } from "@monti-cms/shared-ui";
import { type LucideIcon, PanelLeft } from "lucide-react";
import type { ReactNode } from "react";
import { focusRing } from "./lib/focus-ring.ts";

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

/** 관리 화면 왼쪽의 고정 패널(깊이 단계 1): 머리(로고·사이트 이름·접기), 묶음별 항목, 바닥 칸. */
export function Sidebar({ siteName, onToggle, toggleLabel = "사이드바 접기", children, footer }: SidebarProps) {
	return (
		<aside
			data-slot="sidebar"
			data-monti-level="1"
			className="flex h-full w-60 flex-none flex-col gap-5 rounded-2xl border border-border bg-surface-1 p-3 font-sans text-ink shadow-1"
		>
			<div data-slot="sidebar-header" className="flex items-center gap-2 ps-2">
				<MontiLogo size="sm" />
				<strong className="min-w-0 flex-1 truncate font-semibold text-type-body">{siteName}</strong>
				{onToggle ? (
					<Button variant="quiet" iconOnly aria-label={toggleLabel} onClick={onToggle}>
						<Icon icon={PanelLeft} />
					</Button>
				) : null}
			</div>
			{/* 스크롤 칸이 항목 밖 초점 고리(2px 띄움)와 떠오른 항목의 그림자를 자르지 않게 안쪽 여백을 둔다. */}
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
	label: ReactNode;
	/** SidebarItem들. */
	children: ReactNode;
}

/** 이름 붙은 항목 묶음(`콘텐츠`, `관리`). 사이드바의 마지막 묶음은 바닥 쪽으로 붙는다. */
export function SidebarGroup({ label, children }: SidebarGroupProps) {
	return (
		<div data-slot="sidebar-group" className="flex flex-col last:not-first:mt-auto">
			<div data-slot="sidebar-group-label" className="px-2 pb-1.5 text-label text-type-label">
				{label}
			</div>
			<ul data-slot="sidebar-menu" className="m-0 flex list-none flex-col gap-0.5 p-0">
				{children}
			</ul>
		</div>
	);
}

export interface SidebarItemProps {
	children: ReactNode;
	icon?: LucideIcon;
	/** 폴더 트리 깊이. 0은 맨 위 항목(36px), 1·2는 그 아래 폴더(32px)이고 글자가 위 항목 글자와 줄을 맞춰 들여 쓴다. */
	depth?: 0 | 1 | 2;
	count?: number;
	/** 지금 보고 있는 항목. */
	active?: boolean;
	onClick?: () => void;
}

/**
 * 사이드바 항목. 지금 보는 항목은 밝은 테마에서 바탕 면(흰색)이 그림자와 함께 떠오르고, 어두운 테마에서는 채움이 한 단계 밝아진다.
 * 초점 고리는 outline이라 떠오른 항목의 그림자와 겹치지 않는다.
 */
export function SidebarItem({ children, icon, depth = 0, count, active, onClick }: SidebarItemProps) {
	return (
		<li data-slot="sidebar-menu-item" className="flex">
			<button
				type="button"
				data-slot="sidebar-menu-button"
				data-depth={depth}
				data-active={active || undefined}
				aria-current={active ? "page" : undefined}
				onClick={onClick}
				className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-md border border-transparent bg-transparent ps-2.5 pe-2.5 text-start font-sans text-label text-type-body outline-none not-data-active:hover:bg-hover not-data-active:hover:text-ink data-[depth=1]:h-8 data-[depth=2]:h-8 data-active:border-border data-active:bg-surface-0 data-[depth=1]:ps-9 data-[depth=2]:ps-12.5 data-active:font-semibold data-active:text-ink data-active:shadow-1 dark:data-active:border-transparent dark:data-active:bg-button dark:data-active:shadow-none ${focusRing}`}
			>
				{icon ? <Icon icon={icon} /> : null}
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
