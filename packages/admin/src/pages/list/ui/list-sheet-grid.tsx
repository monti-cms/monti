import { ContextMenu, Icon, LocaleBadge, PageCanvas } from "@monti-cms/ui";
import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import type { Entry } from "../../../data/types.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import type { FolderListing } from "../../../entities/folder/ui/use-folder-collapse.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { withOccurrenceKeys } from "../../../shared/lib/occurrence-keys.ts";
import { TileCard, TileGrid } from "../../../shared/ui/tile-grid.tsx";
import type { ColumnDef } from "../model/columns.ts";
import { extractCoverMediaId, extractPreviewLines } from "../model/rows.ts";
import { useEntryItemDrag } from "./list-dnd.tsx";
import {
	CanvasContextItems,
	type CanvasMenuActions,
	type EntryMenuActions,
	EntryMenuItems,
	EntryMoreMenu,
} from "./list-menus.tsx";
import { ListSheetFolderShelf } from "./list-sheet-folders.tsx";

export interface ListSheetGridProps {
	collection: string;
	folderListing: FolderListing;
	entries: readonly Entry[];
	columns: readonly ColumnDef[];
	selectedLocale: string;
	selectedIds: ReadonlySet<string>;
	mediaLookup: ReadonlyMap<string, string>;
	canvasActions: CanvasMenuActions;
	folderActions: FolderMenuActions;
	entryActions: EntryMenuActions;
	onToggleSelect: (id: string, checked: boolean) => void;
	onSelectFolder: (folderId: string | null) => void;
	transitioning?: boolean;
	/** 필터 결과가 없거나 하위 폴더가 비었을 때 폴더 선반 아래에 표시할 빈 상태 안내. */
	emptyState?: ReactNode;
}

function SheetStatusDot({ status }: { status: "draft" | "changed" | "published" | "untranslated" }) {
	if (status === "published") {
		return <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-status-published" />;
	}
	if (status === "changed") {
		return <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-status-dot-changed" />;
	}
	if (status === "draft") {
		return <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full border border-ink-soft" />;
	}
	return <span aria-hidden="true" className="h-0.5 w-1.5 shrink-0 rounded-full bg-ink-soft" />;
}

function EntrySheetTile({
	collection,
	entry,
	columns,
	selectedLocale,
	selected,
	anySelected,
	selectedIds,
	mediaLookup,
	actions,
	onToggleSelect,
}: {
	collection: string;
	entry: Entry;
	columns: readonly ColumnDef[];
	selectedLocale: string;
	selected: boolean;
	anySelected: boolean;
	selectedIds: ReadonlySet<string>;
	mediaLookup: ReadonlyMap<string, string>;
	actions: EntryMenuActions;
	onToggleSelect: (id: string, checked: boolean) => void;
}) {
	const m = useMessages();
	const { rawTitle, displayTitle, status, isFallback, sourceLocale, listeners, setNodeRef, isDragging } =
		useEntryItemDrag({ entry, selectedLocale, selected, selectedIds, untitled: m.list.untitled });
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
					<div className="fade-bottom-8 flex h-full w-full flex-col gap-1.5 overflow-hidden p-3.5 text-start">
						{withOccurrenceKeys(previewLines).map(({ key, line }) => (
							<p key={key} className="m-0 line-clamp-2 break-keep text-ink-soft text-type-caption leading-relaxed">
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
			href={`#/c/${encodeURIComponent(collection)}/${encodeURIComponent(entry.id)}`}
			onOpen={() => actions.onOpenEntry(entry)}
			meta={
				<span className="flex items-center gap-1.5 text-ink-soft text-type-caption">
					<SheetStatusDot status={status} />
					<span className="truncate">{m.list.statusLabels[status]}</span>
				</span>
			}
			selected={selected}
			anySelected={anySelected}
			checkboxLabel={m.list.select(displayTitle)}
			onToggleSelect={(checked) => onToggleSelect(entry.id, checked)}
			moreMenu={<EntryMoreMenu displayTitle={displayTitle} entry={entry} status={status} actions={actions} size="xs" />}
			contextMenu={<EntryMenuItems entry={entry} status={status} kind="context" actions={actions} />}
		/>
	);
}

/** 글 시트(그리드) 보기: 공용 폴더 선반 + 공용 `TileGrid`/`TileCard` 문서 격자. */
export function ListSheetGrid({
	collection,
	folderListing,
	entries,
	columns,
	selectedLocale,
	selectedIds,
	mediaLookup,
	canvasActions,
	folderActions,
	entryActions,
	onToggleSelect,
	onSelectFolder,
	transitioning = false,
	emptyState,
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
							onSelectFolder={onSelectFolder}
						/>

						{emptyState ? (
							<div className="flex flex-1 items-center justify-center py-16">{emptyState}</div>
						) : (
							<TileGrid>
								{entries.map((entry) => (
									<EntrySheetTile
										key={entry.id}
										collection={collection}
										entry={entry}
										columns={columns}
										selectedLocale={selectedLocale}
										selected={selectedIds.has(entry.id)}
										anySelected={anySelected}
										selectedIds={selectedIds}
										mediaLookup={mediaLookup}
										actions={entryActions}
										onToggleSelect={onToggleSelect}
									/>
								))}
							</TileGrid>
						)}
					</div>
				</PageCanvas>
			}
		>
			<CanvasContextItems {...canvasActions} />
		</ContextMenu>
	);
}
