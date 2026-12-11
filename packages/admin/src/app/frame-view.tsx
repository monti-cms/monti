import { Frame, type ScreenMode, Sidebar, SidebarGroup, SidebarItem, SidebarScreenMode } from "@monti-cms/shared-ui";
import { Document, Image, SettingsAdjust, Tools, TrashCan } from "@monti-cms/shared-ui/icons";
import type { ReactNode } from "react";
import { useMessages } from "../i18n/i18n.tsx";

/** 사이드바에서 지금 있는 곳. */
export type Place = { kind: "collection"; collection: string } | { kind: "media" | "trash" | "tools" | "settings" };

export interface AdminFrameViewProps {
	siteName: string;
	/** 스키마의 컬렉션: 이름, 보이는 이름, 글 수. */
	collections: readonly { name: string; label: string; count: number }[];
	trashCount: number;
	place?: Place;
	rail: boolean;
	onRailChange: (rail: boolean) => void;
	screenMode: ScreenMode;
	onScreenModeChange: (mode: ScreenMode) => void;
	children: ReactNode;
}

/** 관리자 틀(#564 frame.tsx): 컬렉션 · 미디어 위, 휴지통 · 도구 · 설정 아래, 바닥의 화면 모드, 그 옆의 페이지. */
export function AdminFrameView({
	siteName,
	collections,
	trashCount,
	place,
	rail,
	onRailChange,
	screenMode,
	onScreenModeChange,
	children,
}: AdminFrameViewProps) {
	const t = useMessages().nav;
	const at = (kind: Place["kind"]) => place?.kind === kind;
	return (
		<Frame
			sidebar={
				<Sidebar
					label={t.menu}
					title={siteName}
					rail={rail}
					onRailChange={onRailChange}
					resizeKey="monti.admin.sidebarWidth"
					resizeLabel={t.resize}
					footer={
						<SidebarGroup label={t.manage}>
							<SidebarItem
								icon={<TrashCan />}
								label={t.trash}
								end={trashCount || undefined}
								current={at("trash")}
								href="#/trash"
							/>
							<SidebarItem icon={<Tools />} label={t.tools} current={at("tools")} href="#/tools/keys" />
							<SidebarItem
								icon={<SettingsAdjust />}
								label={t.settings}
								current={at("settings")}
								href="#/settings/site"
							/>
						</SidebarGroup>
					}
					foot={<SidebarScreenMode value={screenMode} onValueChange={onScreenModeChange} />}
				>
					<SidebarGroup label={t.content}>
						{collections.map((collection) => (
							<SidebarItem
								key={collection.name}
								icon={<Document />}
								label={collection.label}
								end={collection.count || undefined}
								current={place?.kind === "collection" && place.collection === collection.name}
								href={`#/c/${encodeURIComponent(collection.name)}`}
							/>
						))}
						<SidebarItem icon={<Image />} label={t.media} current={at("media")} href="#/media" />
					</SidebarGroup>
				</Sidebar>
			}
		>
			{children}
		</Frame>
	);
}
