import { SegmentedControl } from "@monti-cms/shared-ui";
import { Sidebar, SidebarGroup, SidebarItem } from "@monti-cms/ui";
import { FileText, Image, KeyRound, type LucideIcon, SlidersHorizontal, Tag, Trash2, User } from "lucide-react";
import type { ReactNode } from "react";
import { useMessages } from "../i18n/i18n.tsx";
import type { Pref } from "../settings/prefs.ts";

/** 사이드바에서 지금 있는 곳. 컬렉션 안에서는 고른 폴더까지. */
export type Place =
	| { kind: "collection"; collection: string; folder?: string }
	| { kind: "media" | "trash" | "keys" | "settings" };

export type ScreenMode = Pref<"screenMode">;

/** 컬렉션 줄의 아이콘 종류. */
export type CollectionIcon = "document" | "tag" | "person";

const COLLECTION_ICON: Record<CollectionIcon, LucideIcon> = { document: FileText, tag: Tag, person: User };

export interface FrameFolder {
	id: string;
	name: string;
	/** 컬렉션 아래 깊이: 1은 맨 위 폴더, 2는 그 안의 폴더. */
	depth: 1 | 2;
	count: number;
}

export interface AdminFrameViewProps {
	siteName: string;
	/** 스키마의 컬렉션: 이름, 보이는 이름, 아이콘, 글 수, 그 아래 폴더(두 단계까지). */
	collections: readonly {
		name: string;
		label: string;
		icon: CollectionIcon;
		count: number;
		folders?: readonly FrameFolder[];
	}[];
	mediaCount: number;
	trashCount: number;
	place?: Place;
	onNavigate: (place: Place) => void;
	screenMode: ScreenMode;
	onScreenModeChange: (mode: ScreenMode) => void;
	children: ReactNode;
}

const isScreenMode = (value: string): value is ScreenMode =>
	value === "system" || value === "light" || value === "dark";

/**
 * 관리자 틀: 떠 있는 사이드바(콘텐츠 · 관리 묶음, 바닥의 화면 모드)와 그 옆의 페이지.
 * 사이드바의 컬렉션 아래에 폴더가 두 단계까지 들여 서고, 지금 보는 폴더가 있으면 그 폴더 줄이 켜진다.
 */
export function AdminFrameView({
	siteName,
	collections,
	mediaCount,
	trashCount,
	place,
	onNavigate,
	screenMode,
	onScreenModeChange,
	children,
}: AdminFrameViewProps) {
	const messages = useMessages();
	const t = messages.nav;
	const at = (kind: Place["kind"]) => place?.kind === kind;
	const inCollection = place?.kind === "collection" ? place : undefined;
	return (
		<div className="flex h-full min-h-0 gap-3 p-3">
			<Sidebar
				siteName={siteName}
				footer={
					<SegmentedControl
						aria-label={messages.theme.label}
						value={screenMode}
						onValueChange={(value) => {
							if (isScreenMode(value)) onScreenModeChange(value);
						}}
						options={[
							{ value: "system", label: messages.theme.system },
							{ value: "light", label: messages.theme.light },
							{ value: "dark", label: messages.theme.dark },
						]}
					/>
				}
			>
				<SidebarGroup label={t.content}>
					{collections.map((collection) => (
						<CollectionItems
							key={collection.name}
							collection={collection}
							current={inCollection?.collection === collection.name ? inCollection : undefined}
							onNavigate={onNavigate}
						/>
					))}
					<SidebarItem
						icon={Image}
						count={mediaCount}
						active={at("media")}
						onClick={() => onNavigate({ kind: "media" })}
					>
						{t.media}
					</SidebarItem>
				</SidebarGroup>
				<SidebarGroup label={t.manage}>
					<SidebarItem
						icon={Trash2}
						count={trashCount || undefined}
						active={at("trash")}
						onClick={() => onNavigate({ kind: "trash" })}
					>
						{t.trash}
					</SidebarItem>
					<SidebarItem icon={KeyRound} active={at("keys")} onClick={() => onNavigate({ kind: "keys" })}>
						{t.keys}
					</SidebarItem>
					<SidebarItem
						icon={SlidersHorizontal}
						active={at("settings")}
						onClick={() => onNavigate({ kind: "settings" })}
					>
						{t.settings}
					</SidebarItem>
				</SidebarGroup>
			</Sidebar>
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
		</div>
	);
}

/** 컬렉션 한 줄과 그 아래 폴더 줄들. 폴더가 켜져 있으면 컬렉션 줄은 꺼진다(지금 보는 곳은 하나다). */
function CollectionItems({
	collection,
	current,
	onNavigate,
}: {
	collection: AdminFrameViewProps["collections"][number];
	current?: { collection: string; folder?: string };
	onNavigate: (place: Place) => void;
}) {
	return (
		<>
			<SidebarItem
				icon={COLLECTION_ICON[collection.icon]}
				count={collection.count}
				active={current !== undefined && current.folder === undefined}
				onClick={() => onNavigate({ kind: "collection", collection: collection.name })}
			>
				{collection.label}
			</SidebarItem>
			{collection.folders?.map((folder) => (
				<SidebarItem
					key={folder.id}
					depth={folder.depth}
					count={folder.count}
					active={current?.folder === folder.id}
					onClick={() => onNavigate({ kind: "collection", collection: collection.name, folder: folder.id })}
				>
					{folder.name}
				</SidebarItem>
			))}
		</>
	);
}
