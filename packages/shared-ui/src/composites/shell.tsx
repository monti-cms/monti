import { Check, ChevronDown, ChevronLeft, Eye, type LucideIcon, Settings } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "../lib/cx.ts";
import { Button } from "../primitives/button.tsx";
import { Icon } from "../primitives/icon.tsx";
import { Menu, MenuItem } from "../primitives/menu.tsx";
import { MontiLogo } from "./logo.tsx";

export interface SidebarProps {
	/** 사이트 이름. 로고는 이 머리줄 맨 앞에만 선다. */
	title: string;
	/** 머리줄 끝의 버튼(접기 등). */
	headAction?: ReactNode;
	/** 맨 아래에 붙는 것(테마 바꾸기 등). */
	footer?: ReactNode;
	children: ReactNode;
}

/** 왼쪽 사이드바: 단계 1 면에 둥근 모서리 20. */
export function Sidebar({ title, headAction, footer, children }: SidebarProps) {
	return (
		<aside className="monti-sidebar" data-monti-level="1">
			<div className="monti-sidebar-head">
				<MontiLogo height={18} />
				<span className="monti-sidebar-title">{title}</span>
				{headAction}
			</div>
			<nav className="monti-sidebar-body">{children}</nav>
			{footer ? <div className="monti-sidebar-foot">{footer}</div> : null}
		</aside>
	);
}

export function SidebarSection({ label, children, bottom }: { label: string; children: ReactNode; bottom?: boolean }) {
	return (
		<div className="monti-sidebar-section" data-bottom={bottom || undefined}>
			<span className="monti-sidebar-label">{label}</span>
			{children}
		</div>
	);
}

export interface SidebarItemProps extends Omit<ComponentProps<"a">, "children"> {
	/** 최상위 항목만 아이콘을 가진다. */
	icon?: LucideIcon;
	/** 0은 최상위, 1·2는 그 아래 폴더. */
	depth?: 0 | 1 | 2;
	count?: number;
	current?: boolean;
	children: ReactNode;
}

export function SidebarItem({ icon, depth = 0, count, current, className, children, ...rest }: SidebarItemProps) {
	return (
		<a
			{...rest}
			className={cx("monti-nav", className)}
			data-depth={depth}
			data-current={current || undefined}
			aria-current={current ? "page" : undefined}
		>
			{icon ? <Icon icon={icon} /> : null}
			<span className="monti-nav-label">{children}</span>
			{count === undefined ? null : <span className="monti-nav-count">{count}</span>}
		</a>
	);
}

export interface TopBarProps {
	backLabel: string;
	onBack?: () => void;
	title: string;
	/** 있으면 제목 옆에 초안/발행본 고르기가 선다. */
	version?: {
		value: string;
		options: ReadonlyArray<{ value: string; label: string; note?: string }>;
		onChange?: (value: string) => void;
	};
	savedLabel?: string;
	onSave?: () => void;
	onPreview?: () => void;
	onPublish?: () => void;
	settingsOpen?: boolean;
	onToggleSettings?: () => void;
}

export function VersionPicker({ value, options, onChange }: NonNullable<TopBarProps["version"]>) {
	const current = options.find((option) => option.value === value);
	return (
		<Menu
			trigger={
				<button type="button" className="monti-version">
					{current?.label}
					<Icon icon={ChevronDown} size="sm" />
				</button>
			}
		>
			{options.map((option) => (
				<MenuItem
					key={option.value}
					onClick={() => onChange?.(option.value)}
					data-selected={option.value === value || undefined}
				>
					<span className="monti-menu-check">{option.value === value ? <Icon icon={Check} size="sm" /> : null}</span>
					{option.label}
					{option.note ? <span className="monti-menu-trail">{option.note}</span> : null}
				</MenuItem>
			))}
		</Menu>
	);
}

/** 편집기 맨 위줄. */
export function TopBar({
	backLabel,
	onBack,
	title,
	version,
	savedLabel,
	onSave,
	onPreview,
	onPublish,
	settingsOpen,
	onToggleSettings,
}: TopBarProps) {
	return (
		<header className="monti-topbar">
			<Button variant="quiet" size="sm" onClick={onBack}>
				<Icon icon={ChevronLeft} />
				{backLabel}
			</Button>
			<span className="monti-topbar-title">{title}</span>
			{version ? <VersionPicker {...version} /> : null}
			<span className="monti-topbar-spacer" />
			{savedLabel ? <span className="monti-topbar-saved">{savedLabel}</span> : null}
			{onSave ? (
				<Button variant="quiet" size="sm" onClick={onSave}>
					저장
				</Button>
			) : null}
			<Button variant="quiet" size="sm" onClick={onPreview}>
				<Icon icon={Eye} />
				미리보기
			</Button>
			{onPublish ? (
				<Button variant="primary" size="sm" onClick={onPublish}>
					발행하기
				</Button>
			) : null}
			<span className="monti-topbar-sep" aria-hidden="true" />
			<Button
				variant="quiet"
				size="sm"
				aria-pressed={settingsOpen}
				data-pressed={settingsOpen || undefined}
				onClick={onToggleSettings}
			>
				<Icon icon={Settings} />글 설정
			</Button>
		</header>
	);
}

export function PageHeader({
	title,
	count,
	children,
}: {
	title: string;
	/** 숫자면 "n편", 글이면 그대로(예: "8개"). */
	count?: number | string;
	children?: ReactNode;
}) {
	return (
		<div className="monti-page-header">
			<h1 className="monti-page-title">{title}</h1>
			{count === undefined ? null : (
				<span className="monti-page-count">{typeof count === "number" ? `${count}편` : count}</span>
			)}
			<span className="monti-topbar-spacer" />
			{children}
		</div>
	);
}
