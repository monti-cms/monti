import { ContextMenu, Icon, LocaleBadge, PageCanvas, StatusLine, TileCard, TileGrid } from "@monti-cms/ui";
import { FileText } from "lucide-react";
import { memo, type ReactNode } from "react";
import type { Entry, Schema } from "../../../data/types.ts";
import { entryPath } from "../../../entities/entry/model/entry.ts";
import type { FolderListing } from "../../../entities/folder/model/shelf.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useHrefOf } from "../../../shared/lib/admin-address.ts";
import { withOccurrenceKeys } from "../../../shared/lib/occurrence-keys.ts";
import { RowContextMenu } from "../../../shared/ui/bulk-context-menu.tsx";
import { VirtualTiles } from "../../../shared/ui/virtual-list.tsx";
import type { ColumnDef } from "../model/columns.ts";
import { extractCoverMediaId, extractPreviewLines, isOutdated } from "../model/rows.ts";
import { type EntryItemProps, useEntryItemDrag } from "./list-dnd.tsx";
import {
	CanvasCreateItems,
	type CanvasMenuActions,
	type EntryMenuActions,
	EntryMenuItems,
	EntryMoreMenu,
	usePublicationMenu,
} from "./list-menus.tsx";
import { ListSheetFolderShelf } from "./list-sheet-folders.tsx";

export interface ListSheetGridProps {
	collection: string;
	schema?: Schema;
	folderListing: FolderListing;
	entries: readonly Entry[];
	columns: readonly ColumnDef[];
	selectedLocale: string;
	selectedIds: ReadonlySet<string>;
	mediaLookup: ReadonlyMap<string, string>;
	/** 글마다 원문이 바뀐 항목 수. 아직 모르거나 못 읽었으면 없다. */
	outdatedCounts?: ReadonlyMap<string, number>;
	canvasActions: CanvasMenuActions;
	folderActions: FolderMenuActions;
	entryActions: EntryMenuActions;
	onToggleSelect: (id: string, checked: boolean, shiftKey: boolean) => void;
	onSelectFolder: (folderId: string | null) => void;
	transitioning?: boolean;
	/** 필터 결과가 없거나 하위 폴더가 비었을 때 폴더 선반 아래에 표시할 빈 상태 안내. */
	emptyState?: ReactNode;
	/** 격자 끝의 이어 불러오기. */
	loadMore?: ReactNode;
}

const EntrySheetTile = memo(function EntrySheetTile({
	entry,
	schema,
	columns,
	selectedLocale,
	selected,
	anySelected,
	mediaLookup,
	outdated,
	actions,
	onToggleSelect,
}: EntryItemProps & {
	columns: readonly ColumnDef[];
	anySelected: boolean;
	mediaLookup: ReadonlyMap<string, string>;
}) {
	const m = useMessages();
	const hrefOf = useHrefOf();
	const { rawTitle, displayTitle, status, statusLabel, isFallback, sourceLocale, listeners, setNodeRef, isDragging } =
		useEntryItemDrag({ entry, schema, selectedLocale });
	const reviewed = usePublicationMenu(entry, status);
	const coverId = extractCoverMediaId(entry, columns);
	const coverUrl = coverId ? mediaLookup.get(coverId) : undefined;
	const previewLines = coverUrl ? [] : extractPreviewLines(entry);

	return (
		<TileCard
			slot="sheet-entry-tile"
			surface={coverUrl ? "fill" : "block"}
			tileRef={setNodeRef}
			tileListeners={listeners}
			dragging={isDragging}
			preview={
				coverUrl ? (
					<img src={coverUrl} alt="" draggable={false} className="h-full w-full object-cover" />
				) : previewLines.length > 0 ? (
					<div className="fade-bottom-8 interaction-overlay-clearance flex h-full w-full flex-col gap-1.5 overflow-hidden p-3.5 text-start">
						{withOccurrenceKeys(previewLines).map(({ key, line }) => (
							<p key={key} className="m-0 line-clamp-2 break-keep text-ink-soft text-type-caption">
								{line}
							</p>
						))}
					</div>
				) : (
					<span className="text-ink-soft">
						<Icon icon={FileText} size="lg" />
					</span>
				)
			}
			title={displayTitle}
			titleTone={rawTitle.length === 0 || isFallback ? "soft" : "ink"}
			titleBadge={isFallback ? <LocaleBadge code={sourceLocale} /> : undefined}
			href={hrefOf(entryPath(entry))}
			onOpen={() => actions.onOpenEntry(entry)}
			meta={<StatusLine status={status} label={statusLabel} note={outdated ? m.list.outdated : undefined} />}
			selected={selected}
			anySelected={anySelected}
			checkboxLabel={m.list.select(displayTitle)}
			onToggleSelect={(checked, shiftKey) => onToggleSelect(entry.id, checked, shiftKey)}
			moreMenu={<EntryMoreMenu displayTitle={displayTitle} entry={entry} status={status} actions={actions} size="xs" />}
			onContextMenuOpenChange={reviewed.onOpenChange}
			contextMenu={
				<RowContextMenu
					selected={selected}
					single={
						<EntryMenuItems
							entry={entry}
							review={reviewed.review}
							status={reviewed.status}
							kind="context"
							actions={actions}
						/>
					}
				/>
			}
		/>
	);
});

/** 글 시트(그리드) 보기: 공용 폴더 선반 + 공용 `TileGrid`/`TileCard` 문서 격자. */
export function ListSheetGrid({
	collection,
	schema,
	folderListing,
	entries,
	columns,
	selectedLocale,
	selectedIds,
	mediaLookup,
	outdatedCounts,
	canvasActions,
	folderActions,
	entryActions,
	onToggleSelect,
	onSelectFolder,
	transitioning = false,
	emptyState,
	loadMore,
}: ListSheetGridProps) {
	const anySelected = selectedIds.size > 0;

	return (
		<ContextMenu
			trigger={
				<PageCanvas>
					<div
						data-slot="list-sheet-grid"
						aria-busy={transitioning || undefined}
						inert={transitioning || undefined}
						className={
							transitioning
								? "pointer-events-none flex min-h-60 flex-1 flex-col gap-5 pt-3 opacity-60 transition-opacity duration-150"
								: "flex min-h-60 flex-1 flex-col gap-5 pt-3"
						}
					>
						<ListSheetFolderShelf
							collection={collection}
							listing={folderListing}
							folderActions={folderActions}
							selectedIds={selectedIds}
							onToggleSelect={onToggleSelect}
							onSelectFolder={onSelectFolder}
						/>

						{emptyState ? (
							<div className="flex flex-1 items-center justify-center py-16">{emptyState}</div>
						) : (
							<VirtualTiles items={entries} grid={TileGrid} rowPx={210} overscan={4}>
								{(entry) => (
									<EntrySheetTile
										key={entry.id}
										collection={collection}
										entry={entry}
										schema={schema}
										columns={columns}
										selectedLocale={selectedLocale}
										selected={selectedIds.has(entry.id)}
										anySelected={anySelected}
										mediaLookup={mediaLookup}
										outdated={isOutdated(entry, selectedLocale, outdatedCounts)}
										actions={entryActions}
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
			<CanvasCreateItems kind="context" {...canvasActions} />
		</ContextMenu>
	);
}
