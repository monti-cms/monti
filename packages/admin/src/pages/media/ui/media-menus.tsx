import { Button, ContextMenuItem, ContextMenuSeparator, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import { ArrowDown, ArrowUp, ArrowUpRight, FolderInput, MoreHorizontal, Trash2 } from "lucide-react";
import type { MediaItem } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import type { MediaKind, MediaOrder } from "../model/media-model.ts";

export const MEDIA_KIND_OPTIONS: readonly (MediaKind | "all")[] = ["all", "image", "video", "audio", "file"];

export function mediaKindOptionLabel(m: Messages, value: MediaKind | "all"): string {
	if (value === "image") return m.media.kindImage;
	if (value === "video") return m.media.kindVideo;
	if (value === "audio") return m.media.kindAudio;
	if (value === "file") return m.media.kindFile;
	return m.media.kindAll;
}

export function mediaFolderHref(folderId: string | null): string {
	return folderId ? `#/media?folder=${encodeURIComponent(folderId)}` : "#/media";
}

export function MediaSortColumnButton({
	label,
	active,
	order,
	onClick,
}: {
	label: string;
	active: boolean;
	order: MediaOrder;
	onClick: () => void;
}) {
	return (
		<Button variant="quiet" size="xs" onClick={onClick}>
			<span className={active ? "font-semibold text-ink" : undefined}>{label}</span>
			{active ? <Icon icon={order === "asc" ? ArrowUp : ArrowDown} size="sm" /> : null}
		</Button>
	);
}

export interface MediaFileMenuActions {
	onOpenFile: (id: string) => void;
	onMoveFile: (item: MediaItem) => void;
	onTrashFile: (item: MediaItem) => void;
}

/** 미디어 파일 타일·표 행의 `Menu` 및 `ContextMenu` 공통 항목(그리드 · 목록 보기 통일). */
export function MediaFileMenuItems({
	item,
	kind,
	actions,
}: {
	item: MediaItem;
	kind: "menu" | "context";
	actions: MediaFileMenuActions;
}) {
	const m = useMessages();
	const Item = kind === "context" ? ContextMenuItem : MenuItem;
	const Separator = kind === "context" ? ContextMenuSeparator : MenuSeparator;
	return (
		<>
			<Item onClick={() => actions.onOpenFile(item.id)}>
				<Icon icon={ArrowUpRight} size="sm" />
				<span>{m.list.open}</span>
			</Item>
			<Item onClick={() => actions.onMoveFile(item)}>
				<Icon icon={FolderInput} size="sm" />
				<span>{m.list.bulk.move}</span>
			</Item>
			<Separator />
			<Item danger onClick={() => actions.onTrashFile(item)}>
				<Icon icon={Trash2} size="sm" />
				<span>{m.media.remove}</span>
			</Item>
		</>
	);
}

/** 미디어 파일 타일·표 행 우측의 `…` 더보기 드롭다운 메뉴. */
export function MediaFileMoreMenu({
	item,
	actions,
	size = "sm",
}: {
	item: MediaItem;
	actions: MediaFileMenuActions;
	size?: "xs" | "sm";
}) {
	const m = useMessages();
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size={size} iconOnly aria-label={`${item.filename} ${m.list.more}`}>
					<Icon icon={MoreHorizontal} size="sm" />
				</Button>
			}
		>
			<MediaFileMenuItems item={item} kind="menu" actions={actions} />
		</Menu>
	);
}
