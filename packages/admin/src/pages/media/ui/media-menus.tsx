import { Button, ContextMenuItem, ContextMenuSeparator, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import { ArrowUpRight, FolderInput, FolderPlus, MoreHorizontal, Trash2 } from "lucide-react";
import type { MediaItem } from "../../../data/types.ts";
import type { MediaKind } from "../../../entities/media/model/media-file.ts";
import { MEDIA_KIND_OPTIONS, mediaKindOptionLabel } from "../../../entities/media/model/media-kind.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { SelectColumnFilter } from "../../../shared/ui/data-table.tsx";

/** 미디어 화면에서 이 폴더의 파일을 여는 관리자 안의 자리. */
export function mediaFilePath(folderId: string | null, fileId: string): string {
	const params = new URLSearchParams();
	if (folderId) params.set("folder", folderId);
	params.set("file", fileId);
	return `/media?${params.toString()}`;
}

/** 미디어 표 `종류` 열 헤더 필터 팝오버. */
export function MediaKindColumnFilter({
	kind,
	onSelectKind,
}: {
	kind: MediaKind | "all";
	onSelectKind: (kind: MediaKind | "all") => void;
}) {
	const m = useMessages();
	return (
		<SelectColumnFilter
			label={m.media.type}
			ariaLabel={m.media.kindFilter}
			value={kind}
			active={kind !== "all"}
			options={MEDIA_KIND_OPTIONS.map((option) => ({ value: option, label: mediaKindOptionLabel(m, option) }))}
			onSelect={onSelectKind}
		/>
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
	disabled = false,
	actions,
}: {
	item: MediaItem;
	kind: "menu" | "context";
	disabled?: boolean;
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
			<Item disabled={disabled} onClick={() => actions.onMoveFile(item)}>
				<Icon icon={FolderInput} size="sm" />
				<span>{m.list.bulk.move}</span>
			</Item>
			<Separator />
			<Item danger disabled={disabled} onClick={() => actions.onTrashFile(item)}>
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
	disabled = false,
	size = "sm",
}: {
	item: MediaItem;
	actions: MediaFileMenuActions;
	disabled?: boolean;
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
			<MediaFileMenuItems item={item} kind="menu" disabled={disabled} actions={actions} />
		</Menu>
	);
}

/** 미디어 빈 영역 우클릭 `ContextMenu` 항목(새 폴더). */
export function MediaCanvasMenuItems({ onCreateFolder }: { onCreateFolder: () => void }) {
	const m = useMessages();
	return (
		<ContextMenuItem onClick={onCreateFolder}>
			<Icon icon={FolderPlus} size="sm" />
			{m.media.newFolder}
		</ContextMenuItem>
	);
}
