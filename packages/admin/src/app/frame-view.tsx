import {
	AppFrame,
	Button,
	Icon,
	Segmented,
	Sidebar,
	SidebarItem,
	SidebarSection,
	useUiLabels,
} from "@monti-cms/shared-ui";
import { FileText, Image, PanelLeftClose, Settings, Tag, Trash2, Users, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { useMessages } from "../i18n/i18n.tsx";

/** 사이드바에서 지금 있는 곳. */
export type Place =
	| { kind: "collection"; collection: string; folder?: string }
	| { kind: "media" | "trash" | "tools" | "settings" };

export type ScreenMode = "system" | "light" | "dark";

/** 사이드바의 폴더 한 줄(컬렉션 아래, 깊이 1 · 2). */
export interface FolderRow {
	id: string;
	name: string;
	depth: 1 | 2;
	count: number;
}

export interface AdminFrameViewProps {
	siteName: string;
	/** 스키마의 컬렉션: 이름, 보이는 이름, 글 수, 그 아래 폴더. */
	collections: readonly { name: string; label: string; count: number; folders?: readonly FolderRow[] }[];
	mediaCount: number;
	trashCount: number;
	place?: Place;
	/** 사이드바를 접었는지. */
	rail: boolean;
	onRailChange: (rail: boolean) => void;
	screenMode: ScreenMode;
	onScreenModeChange: (mode: ScreenMode) => void;
	/** 사이드바 없이 페이지만(편집기). */
	bare?: boolean;
	children: ReactNode;
}

/** 컬렉션 줄의 아이콘(데모 스키마의 이름), 모르는 컬렉션은 문서. */
const iconOf = (name: string) => (name === "tags" ? Tag : name === "people" ? Users : FileText);

/** 관리자 틀: 콘텐츠(컬렉션 · 폴더 · 미디어) 위, 관리(휴지통 · 도구 · 설정) 아래, 바닥의 화면 모드. */
export function AdminFrameView({
	siteName,
	collections,
	mediaCount,
	trashCount,
	place,
	rail,
	onRailChange,
	screenMode,
	onScreenModeChange,
	bare,
	children,
}: AdminFrameViewProps) {
	const t = useMessages().nav;
	const labels = useUiLabels();
	const at = (kind: Place["kind"]) => place?.kind === kind;
	if (bare) return <AppFrame>{children}</AppFrame>;
	const sidebar = (
		<Sidebar
			title={siteName}
			headAction={
				<Button variant="quiet" size="sm" iconOnly aria-label={labels.collapse} onClick={() => onRailChange(true)}>
					<Icon icon={PanelLeftClose} />
				</Button>
			}
			footer={
				<Segmented
					aria-label={labels.theme}
					value={screenMode}
					onValueChange={(value) => onScreenModeChange(value as ScreenMode)}
					options={[
						{ value: "system", label: labels.themeSystem },
						{ value: "light", label: labels.themeLight },
						{ value: "dark", label: labels.themeDark },
					]}
				/>
			}
		>
			<SidebarSection label={t.content}>
				{collections.map((collection) => {
					const here = place?.kind === "collection" && place.collection === collection.name;
					const href = `#/c/${encodeURIComponent(collection.name)}`;
					return [
						<SidebarItem
							key={collection.name}
							icon={iconOf(collection.name)}
							count={collection.count}
							current={here && place.folder === undefined}
							href={href}
						>
							{collection.label}
						</SidebarItem>,
						...(collection.folders ?? []).map((folder) => (
							<SidebarItem
								key={folder.id}
								depth={folder.depth}
								count={folder.count}
								current={here && place.folder === folder.id}
								href={`${href}?folder=${encodeURIComponent(folder.id)}`}
							>
								{folder.name}
							</SidebarItem>
						)),
					];
				})}
				<SidebarItem icon={Image} count={mediaCount} current={at("media")} href="#/media">
					{t.media}
				</SidebarItem>
			</SidebarSection>
			<SidebarSection label={t.manage} bottom>
				<SidebarItem icon={Trash2} count={trashCount || undefined} current={at("trash")} href="#/trash">
					{t.trash}
				</SidebarItem>
				<SidebarItem icon={Wrench} current={at("tools")} href="#/tools/keys">
					{t.tools}
				</SidebarItem>
				<SidebarItem icon={Settings} current={at("settings")} href="#/settings/site">
					{t.settings}
				</SidebarItem>
			</SidebarSection>
		</Sidebar>
	);
	return (
		<AppFrame sidebar={sidebar} collapsed={rail} onExpand={() => onRailChange(false)}>
			{children}
		</AppFrame>
	);
}
