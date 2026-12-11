import { createContext, type ReactNode, useContext } from "react";
import { Moon, Screen, SidePanelClose, SidePanelOpen, Sun } from "../icons.ts";
import { CutText } from "../primitives/cut-text.tsx";
import { IconButton } from "../primitives/icon-button.tsx";
import { useUiLabels } from "../primitives/labels.tsx";
import { DropdownMenu, MenuRadioGroup, MenuRadioItem } from "../primitives/menu.tsx";
import { ResizeHandle, useResizableWidth } from "../primitives/resize-handle.tsx";
import { Segmented } from "../primitives/segmented.tsx";
import { Tooltip } from "../primitives/tooltip.tsx";
import { NavLink, type NavLinkProps } from "./nav-link.tsx";

/** 끌기 전의 사이드바 너비(`width-sidebar`). */
const SIDEBAR_WIDTH = 232;

/** 레일로 접혔는지: 행이 아이콘만 남긴다. */
const RailContext = createContext(false);
function SidebarRail({ value, children }: { value: boolean; children: ReactNode }) {
	return <RailContext value={value}>{children}</RailContext>;
}

export interface SidebarProps {
	/** 화면 읽기 이름("관리자 메뉴"). */
	label: string;
	/** 머리 줄의 사이트 이름(14px 600). 값이라 길면 "…"로 잘린다. 레일에서는 숨는다. */
	title: string;
	/** 아이콘만 있는 48px 레일로 접힘. */
	rail?: boolean;
	/** 접기 · 펼치기 버튼을 누르면. 없으면 버튼이 없다. */
	onRailChange?: (rail: boolean) => void;
	/** 위쪽 묶음(콘텐츠). */
	children: ReactNode;
	/** 아래쪽 묶음(휴지통, 활동 기록, 도구, 설정). */
	footer?: ReactNode;
	/** 맨 아래의 화면 모드(`SidebarScreenMode`). */
	foot?: ReactNode;
	/** 끌어 바꾼 너비(200–400px, 시작 232px)를 이 브라우저에 기억할 이름. */
	resizeKey?: string;
	/** 너비 손잡이의 이름("사이드바 너비 조절"). */
	resizeLabel?: string;
}

/** 도구 바탕의 왼쪽 내비게이션(232px, 끌어서 200–400px, 레일 48px). 오른쪽 가장자리에 선, 52px 머리, 묶음의 행, 바닥. */
export function Sidebar({
	label,
	title,
	rail = false,
	onRailChange,
	children,
	footer,
	foot,
	resizeKey = "sidebar",
	resizeLabel,
}: SidebarProps) {
	const labels = useUiLabels();
	const size = useResizableWidth({ key: resizeKey, initial: SIDEBAR_WIDTH, min: 200, max: 400 });
	return (
		<nav
			className="mt-sidebar"
			aria-label={label}
			data-rail={rail || undefined}
			data-shape="square"
			style={rail ? undefined : { width: size.width }}
		>
			{!rail && (
				<ResizeHandle
					value={size.width}
					min={size.min}
					max={size.max}
					onChange={size.change}
					onReset={size.reset}
					resizing={size.resizing}
					label={resizeLabel}
				/>
			)}
			<div className="mt-sidebar-head">
				{!rail && (
					<span className="mt-sidebar-title">
						<CutText>{title}</CutText>
					</span>
				)}
				{onRailChange && (
					<IconButton
						label={rail ? labels.expand : labels.collapse}
						size="sm"
						onClick={() => onRailChange(!rail)}
						side="right"
					>
						{rail ? <SidePanelOpen /> : <SidePanelClose />}
					</IconButton>
				)}
			</div>
			<SidebarRail value={rail}>
				<div className="mt-sidebar-content">{children}</div>
				{footer !== undefined && <div className="mt-sidebar-footer">{footer}</div>}
				{foot !== undefined && <div className="mt-sidebar-foot">{foot}</div>}
			</SidebarRail>
		</nav>
	);
}

/** 사이드바의 행 목록 하나(행 사이 2px). */
export function SidebarGroup({ children, label }: { children: ReactNode; label?: string }) {
	return (
		<ul className="mt-sidebar-group" aria-label={label}>
			{children}
		</ul>
	);
}

export interface SidebarItemProps extends Omit<NavLinkProps, "place" | "iconOnly" | "depth"> {
	/** 열린 컬렉션의 폴더 트리(`SidebarItem depth`). 레일에서는 보이지 않는다. */
	children?: ReactNode;
	/** 폴더 행의 깊이(1–4). */
	depth?: 1 | 2 | 3 | 4;
}

/** 사이드바의 한 행. 레일에서는 아이콘만 남고, 가리키면 툴팁이 이름과 수를 말한다("활동 기록 실패 1"). */
export function SidebarItem({ children, depth, ...link }: SidebarItemProps) {
	const rail = useContext(RailContext);
	if (rail && depth !== undefined) return null;
	const row = <NavLink {...link} place="sidebar" depth={depth} iconOnly={rail} />;
	const said = [
		link.label,
		link.endLabel,
		typeof link.end === "string" || typeof link.end === "number" ? link.end : undefined,
	]
		.filter((part) => part !== undefined && part !== "")
		.join(" ");
	return (
		<li className="mt-sidebar-item">
			{rail ? (
				<Tooltip label={said} side="right">
					{row}
				</Tooltip>
			) : (
				row
			)}
			{!rail && children !== undefined && <ul className="mt-sidebar-group mt-sidebar-sub">{children}</ul>}
		</li>
	);
}

export type ScreenMode = "system" | "light" | "dark";

/** 맨 아래의 화면 모드: 펼치면 세 칸 토글(시스템 · 밝게 · 어둡게), 레일에서는 지금 모드의 아이콘 버튼과 위로 열리는 메뉴. */
export function SidebarScreenMode({
	value,
	onValueChange,
}: {
	value: ScreenMode;
	onValueChange: (mode: ScreenMode) => void;
}) {
	const labels = useUiLabels();
	const rail = useContext(RailContext);
	const modes = [
		{ value: "system", label: labels.themeSystem, icon: <Screen /> },
		{ value: "light", label: labels.themeLight, icon: <Sun /> },
		{ value: "dark", label: labels.themeDark, icon: <Moon /> },
	] as const;
	const current = modes.find((mode) => mode.value === value) ?? modes[0];
	if (rail)
		return (
			<DropdownMenu
				side="top"
				label={labels.theme}
				trigger={
					<IconButton label={`${labels.theme}: ${current.label}`} side="right">
						{current.icon}
					</IconButton>
				}
			>
				<MenuRadioGroup value={value} onValueChange={onValueChange}>
					{modes.map((mode) => (
						<MenuRadioItem key={mode.value} value={mode.value}>
							{mode.label}
						</MenuRadioItem>
					))}
				</MenuRadioGroup>
			</DropdownMenu>
		);
	return <Segmented label={labels.theme} width="full" items={modes} value={value} onValueChange={onValueChange} />;
}
