import { type LucideIcon, PanelLeft } from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { Button, Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { focusRing } from "../lib/utils.ts";

// shadcn/ui(base-nova) sidebar의 짜임. 펼치면 로고 · 사이트 이름 · 접기 버튼이 머리에 서고, 접으면 아이콘만 남은 64px 줄이 된다.
// 고른 항목은 selected 회색 채움. 틀 위라 그림자 · 테두리가 없다.

const CollapsedContext = createContext(false);

export interface SidebarProps {
	/** 사이트 이름 앞에 서는 브랜드 마크(예: `MontiEyes`). 접히면 숨는다. */
	brand?: ReactNode;
	siteName: ReactNode;
	/** 접혔으면 아이콘만 남은 64px 줄로 선다. */
	collapsed?: boolean;
	/** 접기 · 펼치기 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onToggle?: () => void;
	/** 접기 · 펼치기 버튼의 이름. */
	toggleLabel?: string;
	/** SidebarGroup들. */
	children: ReactNode;
	/** 맨 아래 칸(휴지통 · 설정을 담은 SidebarGroup). */
	footer?: ReactNode;
}

/** 관리 화면 왼쪽의 고정 패널(회색 틀 위): 머리(로고 · 사이트 이름 · 접기), 항목, 바닥 칸. */
export function Sidebar(inputProps: SidebarProps) {
	const uiText = useUiMessages();
	const {
		brand,
		siteName,
		collapsed = false,
		onToggle,
		toggleLabel = uiText.collapseSidebar,
		children,
		footer,
	} = inputProps;

	const toggle = onToggle ? (
		<Tooltip side={collapsed ? "right" : "top"} label={toggleLabel}>
			<Button variant="quiet" size="md" iconOnly aria-label={toggleLabel} onClick={onToggle}>
				<Icon icon={PanelLeft} />
			</Button>
		</Tooltip>
	) : null;
	return (
		<CollapsedContext.Provider value={collapsed}>
			<aside
				data-slot="sidebar"
				data-collapsed={collapsed || undefined}
				data-monti-surface="frame"
				className="flex h-full w-60 flex-none flex-col gap-4 bg-frame px-3 pt-4 pb-3 font-sans text-ink data-collapsed:w-16"
			>
				{/* 바닥 마지막 항목이 창 끝에 붙지 않게 아래 여백을 좌우와 같은 12px로 둔다. */}
				<div
					data-slot="sidebar-header"
					className={`flex h-8 flex-none items-center gap-2.5 ${collapsed ? "" : "ps-2"}`}
				>
					{collapsed ? (
						<div className="flex w-full justify-center">{toggle}</div>
					) : (
						<>
							{brand ? <span className="flex flex-none items-center">{brand}</span> : null}
							<strong className="min-w-0 flex-1 truncate text-type-heading-lg">{siteName}</strong>
							{toggle}
						</>
					)}
				</div>
				{/* 스크롤 칸이 항목 밖 초점 고리를 자르지 않게 안쪽 여백을 둔다. */}
				<nav data-slot="sidebar-content" className="-m-1 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-1">
					{children}
				</nav>
				{footer ? (
					<div data-slot="sidebar-footer" className="flex flex-col gap-2">
						{footer}
					</div>
				) : null}
			</aside>
		</CollapsedContext.Provider>
	);
}

export interface SidebarGroupProps {
	/** SidebarItem들. */
	children: ReactNode;
}

/** 항목 묶음. 위에서부터 차례로 쌓인다. */
export function SidebarGroup({ children }: SidebarGroupProps) {
	return (
		<ul data-slot="sidebar-menu" className="m-0 flex list-none flex-col gap-0.5 p-0">
			{children}
		</ul>
	);
}

export interface SidebarItemProps {
	children: ReactNode;
	icon: LucideIcon;
	count?: number;
	/** 지금 보고 있는 항목. */
	active?: boolean;
	onClick?: () => void;
}

/**
 * 사이드바 항목. 지금 보는 항목은 `selected` 회색 채움에 ink 아이콘 · 글자로 선다(테두리 · 그림자 없음).
 * 사이드바가 접히면 아이콘만 남고, 가리키면 이름과 개수가 말풍선으로 뜬다.
 */
export function SidebarItem({ children, icon, count, active, onClick }: SidebarItemProps) {
	const collapsed = useContext(CollapsedContext);
	const button = (
		<button
			type="button"
			data-slot="sidebar-menu-button"
			data-active={active || undefined}
			aria-current={active ? "page" : undefined}
			onClick={onClick}
			className={`state-layer flex h-8 w-full cursor-pointer items-center gap-2 rounded-control bg-transparent px-2.5 text-start font-medium font-sans text-ink-soft text-type-menu outline-none not-data-active:hover:text-ink data-active:bg-selected data-active:font-semibold data-active:text-ink ${collapsed ? "justify-center" : ""} ${focusRing}`}
		>
			<Icon icon={icon} size="sm" />
			<span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{children}</span>
			{count === undefined || collapsed ? null : (
				<span data-slot="sidebar-menu-badge" className="font-medium text-ink-soft text-type-caption tabular-nums">
					{count}
				</span>
			)}
		</button>
	);
	return (
		<li data-slot="sidebar-menu-item" className="flex">
			{collapsed ? (
				<Tooltip
					side="right"
					label={
						<span className="flex items-center gap-2">
							{children}
							{count === undefined ? null : <span className="font-medium text-ink-soft tabular-nums">{count}</span>}
						</span>
					}
				>
					{button}
				</Tooltip>
			) : (
				button
			)}
		</li>
	);
}
