import { Frame, type ScreenMode, Sidebar, SidebarGroup, SidebarItem, SidebarScreenMode } from "@monti-cms/shared-ui";
import { Document, Image, SettingsAdjust, Tag, Tools, TrashCan, User } from "@monti-cms/shared-ui/icons";
import type { ReactNode } from "react";
import { useMessages } from "../i18n/i18n.tsx";

/** 사이드바에서 지금 있는 곳. */
export type Place =
	| { kind: "collection"; collection: string; folder?: string }
	| { kind: "media" | "trash" | "tools" | "settings" };

export interface AdminFrameViewProps {
	siteName: string;
	/** 스키마의 컬렉션: 이름, 보이는 이름, 글 수. */
	collections: readonly {
		name: string;
		label: string;
		count: number;
		/** 이름 앞의 아이콘 종류(없으면 문서). */
		icon?: "document" | "tag" | "person";
		/** 연 컬렉션의 폴더 트리(깊이 1부터, 이름순). 폴더 행은 그 폴더의 목록으로 간다. */
		folders?: readonly { id: string; name: string; depth: number }[];
	}[];
	trashCount: number;
	place?: Place;
	rail: boolean;
	onRailChange: (rail: boolean) => void;
	screenMode: ScreenMode;
	onScreenModeChange: (mode: ScreenMode) => void;
	children: ReactNode;
}

/** 컬렉션 아이콘 종류 → shared-ui 아이콘(Sidebar 이야기와 같다). */
const COLLECTION_ICON = { document: Document, tag: Tag, person: User } as const;

function CollectionIconOf({ kind = "document" }: { kind?: keyof typeof COLLECTION_ICON }) {
	const Icon = COLLECTION_ICON[kind];
	return <Icon />;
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
						{collections.map((collection) => {
							const here = place?.kind === "collection" && place.collection === collection.name;
							const href = `#/c/${encodeURIComponent(collection.name)}`;
							return (
								<SidebarItem
									key={collection.name}
									icon={<CollectionIconOf kind={collection.icon} />}
									label={collection.label}
									end={collection.count || undefined}
									current={here && place.folder === undefined}
									href={href}
								>
									{collection.folders && collection.folders.length > 0
										? collection.folders.map((folder) => (
												<SidebarItem
													key={folder.id}
													label={folder.name}
													depth={Math.min(folder.depth, 4) as 1 | 2 | 3 | 4}
													current={here && place.folder === folder.id}
													href={`${href}?folder=${encodeURIComponent(folder.id)}`}
												/>
											))
										: undefined}
								</SidebarItem>
							);
						})}
						<SidebarItem icon={<Image />} label={t.media} current={at("media")} href="#/media" />
					</SidebarGroup>
				</Sidebar>
			}
		>
			{children}
		</Frame>
	);
}
