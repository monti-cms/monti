import { ContextMenu, ContextMenuItem, Icon } from "@monti-cms/ui";
import { FolderPlus } from "lucide-react";
import type { Folder, MediaItem } from "../../../data/types.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import { FolderShelf } from "../../../entities/folder/ui/folder-shelf.tsx";
import { mediaFolderHref, mediaMetaText } from "../../../entities/media/model/media-file.ts";
import { MediaThumb } from "../../../entities/media/ui/media-thumb.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { TileCard, TileGrid } from "../../../shared/ui/tile-grid.tsx";
import { type MediaFileMenuActions, MediaFileMenuItems, MediaFileMoreMenu, mediaFileHref } from "./media-menus.tsx";

export interface MediaGridProps {
	currentFolderId: string | null;
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
	items: readonly MediaItem[];
	activeFileId?: string;
	selectedIds: ReadonlySet<string>;
	pending?: boolean;
	transitioning?: boolean;
	folderActions: FolderMenuActions & { onOpenParent: (folderId: string | null) => void };
	fileActions: MediaFileMenuActions;
	onCreateFolder: () => void;
	onToggleSelect: (id: string, checked: boolean) => void;
}

/** 미디어 그리드 보기: 공용 상단 폴더 선반 + 공용 `TileGrid`/`TileCard` 파일 격자. */
export function MediaGrid({
	currentFolderId,
	inSubfolder,
	parentFolderId,
	folders,
	items,
	activeFileId,
	selectedIds,
	pending = false,
	transitioning = false,
	folderActions,
	fileActions,
	onCreateFolder,
	onToggleSelect,
}: MediaGridProps) {
	const m = useMessages();
	const anySelected = selectedIds.size > 0;

	return (
		<ContextMenu
			trigger={
				<div
					data-slot="media-grid-canvas"
					aria-busy={transitioning || undefined}
					inert={transitioning || undefined}
					className={`flex min-h-60 flex-1 flex-col gap-5 pt-3 ${transitioning ? "pointer-events-none opacity-60 transition-opacity" : ""}`}
				>
					<FolderShelf
						inSubfolder={inSubfolder}
						parentFolderId={parentFolderId}
						folders={folders}
						folderHref={mediaFolderHref}
						actions={folderActions}
						menuActions={folderActions}
					/>

					<TileGrid>
						{items.map((item) => (
							<TileCard
								key={item.id}
								slot="media-file-tile"
								surface="fill"
								preview={<MediaThumb item={item} />}
								title={item.filename}
								href={mediaFileHref(currentFolderId, item.id)}
								onOpen={() => fileActions.onOpenFile(item.id)}
								meta={
									<span className="truncate text-ink-soft text-type-caption tabular-nums">{mediaMetaText(item)}</span>
								}
								selected={selectedIds.has(item.id)}
								active={activeFileId === item.id}
								anySelected={anySelected}
								checkboxLabel={m.media.select(item.filename)}
								onToggleSelect={(checked) => onToggleSelect(item.id, checked)}
								moreMenu={<MediaFileMoreMenu item={item} actions={fileActions} disabled={pending} size="xs" />}
								contextMenu={<MediaFileMenuItems item={item} kind="context" disabled={pending} actions={fileActions} />}
							/>
						))}
					</TileGrid>
				</div>
			}
		>
			<ContextMenuItem onClick={onCreateFolder}>
				<Icon icon={FolderPlus} size="sm" />
				<span>{m.media.newFolder}</span>
			</ContextMenuItem>
		</ContextMenu>
	);
}
