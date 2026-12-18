import {
	Button,
	ContextMenuItem,
	ContextMenuSeparator,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	Popover,
	PopoverItem,
} from "@monti-cms/ui";
import {
	ArrowDown,
	ArrowUp,
	ArrowUpRight,
	Check,
	ChevronDown,
	FolderInput,
	FolderPlus,
	MoreHorizontal,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import type { MediaItem } from "../../../data/types.ts";
import type { MediaKind, MediaOrder } from "../../../entities/media/model/media-file.ts";
import { MEDIA_KIND_OPTIONS, mediaKindOptionLabel } from "../../../entities/media/model/media-kind.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export function mediaFileHref(folderId: string | null, fileId: string): string {
	const params = new URLSearchParams();
	if (folderId) params.set("folder", folderId);
	params.set("file", fileId);
	return `#/media?${params.toString()}`;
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

/** 미디어 표 `종류` 열 헤더 필터 팝오버. */
export function MediaKindColumnFilter({
	kind,
	onSelectKind,
}: {
	kind: MediaKind | "all";
	onSelectKind: (kind: MediaKind | "all") => void;
}) {
	const m = useMessages();
	const [open, setOpen] = useState(false);
	return (
		<Popover
			open={open}
			onOpenChange={setOpen}
			align="start"
			trigger={
				<Button variant="quiet" size="xs" aria-label={m.media.kindFilter}>
					<span className={kind !== "all" ? "font-semibold text-primary" : undefined}>{m.media.type}</span>
					<Icon icon={ChevronDown} size="sm" />
				</Button>
			}
		>
			<div className="flex min-w-36 flex-col gap-0.5">
				{MEDIA_KIND_OPTIONS.map((option) => (
					<PopoverItem
						key={option}
						selected={kind === option}
						onClick={() => {
							onSelectKind(option);
							setOpen(false);
						}}
					>
						<span className="flex-1">{mediaKindOptionLabel(m, option)}</span>
						<span className="inline-flex w-4 shrink-0 justify-end">
							{kind === option ? <Icon icon={Check} size="sm" /> : null}
						</span>
					</PopoverItem>
				))}
			</div>
		</Popover>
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
