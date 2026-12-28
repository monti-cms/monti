import { ContextMenu, PageCanvas, TileCard, TileGrid } from "@monti-cms/ui";
import { memo, type ReactNode } from "react";
import type { MediaItem } from "../../../data/types.ts";
import type { FolderListing } from "../../../entities/folder/model/shelf.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import { FolderShelf } from "../../../entities/folder/ui/folder-shelf.tsx";
import { mediaFolderPath, mediaMetaText } from "../../../entities/media/model/media-file.ts";
import { MediaThumb } from "../../../entities/media/ui/media-thumb.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useHrefOf } from "../../../shared/lib/admin-address.ts";
import { RowContextMenu } from "../../../shared/ui/bulk-context-menu.tsx";
import { VirtualTiles } from "../../../shared/ui/virtual-list.tsx";
import {
	MediaCanvasMenuItems,
	type MediaFileMenuActions,
	MediaFileMenuItems,
	MediaFileMoreMenu,
	mediaFilePath,
} from "./media-menus.tsx";

export interface MediaGridProps {
	currentFolderId: string | null;
	folderListing: FolderListing;
	items: readonly MediaItem[];
	activeFileId?: string;
	selectedIds: ReadonlySet<string>;
	pending?: boolean;
	transitioning?: boolean;
	/** 필터 결과가 없거나 하위 폴더가 비었을 때 폴더 선반 아래에 표시할 빈 상태 안내. */
	emptyState?: ReactNode;
	/** 격자 끝의 이어 불러오기. */
	loadMore?: ReactNode;
	folderActions: FolderMenuActions & { onOpenParent: (folderId: string | null) => void };
	fileActions: MediaFileMenuActions;
	onCreateFolder: () => void;
	onToggleSelect: (id: string, checked: boolean, shiftKey: boolean) => void;
}

/** 그리드의 파일 하나. */
const MediaFileTile = memo(function MediaFileTile({
	item,
	currentFolderId,
	selected,
	anySelected,
	active,
	pending,
	fileActions,
	onToggleSelect,
}: Pick<MediaGridProps, "currentFolderId" | "fileActions" | "onToggleSelect"> & {
	item: MediaItem;
	selected: boolean;
	anySelected: boolean;
	active: boolean;
	pending: boolean;
}) {
	const m = useMessages();
	const hrefOf = useHrefOf();
	return (
		<TileCard
			slot="media-file-tile"
			surface="fill"
			preview={<MediaThumb item={item} />}
			title={item.filename}
			href={hrefOf(mediaFilePath(currentFolderId, item.id))}
			onOpen={() => fileActions.onOpenFile(item.id)}
			meta={<span className="truncate text-ink-soft text-type-caption tabular-nums">{mediaMetaText(item)}</span>}
			selected={selected}
			active={active}
			anySelected={anySelected}
			checkboxLabel={m.media.select(item.filename)}
			onToggleSelect={(checked, shiftKey) => onToggleSelect(item.id, checked, shiftKey)}
			moreMenu={<MediaFileMoreMenu item={item} actions={fileActions} disabled={pending} size="xs" />}
			contextMenu={
				<RowContextMenu
					selected={selected}
					single={<MediaFileMenuItems item={item} kind="context" disabled={pending} actions={fileActions} />}
				/>
			}
		/>
	);
});

/** 미디어 그리드 보기: 공용 상단 폴더 선반 + 공용 `TileGrid`/`TileCard` 파일 격자. */
export function MediaGrid({
	currentFolderId,
	folderListing,
	items,
	activeFileId,
	selectedIds,
	pending = false,
	transitioning = false,
	emptyState,
	loadMore,
	folderActions,
	fileActions,
	onCreateFolder,
	onToggleSelect,
}: MediaGridProps) {
	const hrefOf = useHrefOf();
	const anySelected = selectedIds.size > 0;

	return (
		<ContextMenu
			trigger={
				<PageCanvas>
					<div
						data-slot="media-grid-canvas"
						aria-busy={transitioning || undefined}
						inert={transitioning || undefined}
						className={`flex min-h-60 flex-1 flex-col gap-5 pt-3 ${transitioning ? "pointer-events-none opacity-60 transition-opacity" : ""}`}
					>
						<FolderShelf
							listing={folderListing}
							folderHref={(folderId) => hrefOf(mediaFolderPath(folderId))}
							actions={folderActions}
							menuActions={folderActions}
							selection={{ selectedIds, onToggleSelect }}
						/>

						{emptyState ?? (
							<VirtualTiles items={items} grid={TileGrid} rowPx={210} overscan={4}>
								{(item) => (
									<MediaFileTile
										key={item.id}
										item={item}
										currentFolderId={currentFolderId}
										selected={selectedIds.has(item.id)}
										anySelected={anySelected}
										active={activeFileId === item.id}
										pending={pending}
										fileActions={fileActions}
										onToggleSelect={onToggleSelect}
									/>
								)}
							</VirtualTiles>
						)}
					</div>
					{loadMore}
				</PageCanvas>
			}
		>
			<MediaCanvasMenuItems onCreateFolder={onCreateFolder} />
		</ContextMenu>
	);
}
