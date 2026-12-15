import { ContextMenu, Icon } from "@monti-cms/ui";
import { FileText } from "lucide-react";
import type { Entry, Folder } from "../../../data/types.ts";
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
	type FolderMenuActions,
} from "./list-menus.tsx";
import { ListSheetFolderShelf } from "./list-sheet-folders.tsx";

export interface ListSheetGridProps {
	collection: string;
	inSubfolder?: boolean;
	parentFolderId?: string | null;
	folders: readonly Folder[];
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
}

function SheetStatusDot({ status }: { status: "draft" | "changed" | "published" | "untranslated" }) {
	if (status === "published") {
		return <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-status-published" />;
	}
	if (status === "changed") {
		return <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-status-dot-changed" />;
	}
	if (status === "draft") {
		return <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full border border-muted" />;
	}
	return <span aria-hidden="true" className="h-0.5 w-1.5 shrink-0 rounded-full bg-muted" />;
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
	const { rawTitle, displayTitle, status, isFallback, sourceLocale, listeners, setNodeRef, isDragging, suppressClick } =
		useEntryItemDrag({ entry, selectedLocale, selected, selectedIds, untitled: m.list.untitled });
	const coverId = extractCoverMediaId(entry, columns);
	const coverUrl = coverId ? mediaLookup.get(coverId) : undefined;
	const previewLines = coverUrl ? [] : extractPreviewLines(entry);

	return (
		<TileCard
			slot="sheet-entry-tile"
			surface={coverUrl ? "fill" : "subtle"}
			tileRef={setNodeRef}
			tileListeners={listeners}
			dragging={isDragging}
			preview={
				coverUrl ? (
					<img src={coverUrl} alt="" draggable={false} className="h-full w-full object-cover" />
				) : previewLines.length > 0 ? (
					<div className="flex h-full w-full flex-col gap-1.5 overflow-hidden p-3.5 text-start">
						{withOccurrenceKeys(previewLines).map(({ key, line }) => (
							<p key={key} className="m-0 line-clamp-2 break-keep text-label text-type-caption leading-relaxed">
								{line}
							</p>
						))}
						<span
							aria-hidden="true"
							className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-surface-subtle to-transparent"
						/>
					</div>
				) : (
					<span className="text-muted">
						<Icon icon={FileText} size="lg" />
					</span>
				)
			}
			title={displayTitle}
			titleTone={rawTitle.length === 0 ? "muted" : isFallback ? "label" : "ink"}
			titleBadge={
				isFallback ? (
					<span className="shrink-0 rounded-xs bg-fill px-1.5 py-0.5 font-mono text-muted text-type-caption">
						{sourceLocale.toUpperCase()}
					</span>
				) : undefined
			}
			href={`#/c/${encodeURIComponent(collection)}/${encodeURIComponent(entry.id)}`}
			onOpen={() => {
				if (!suppressClick()) actions.onOpenEntry(entry);
			}}
			meta={
				<span className="flex items-center gap-1.5 text-muted text-type-caption">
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
	inSubfolder = false,
	parentFolderId = null,
	folders,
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
}: ListSheetGridProps) {
	const anySelected = selectedIds.size > 0;

	return (
		<ContextMenu
			trigger={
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
						inSubfolder={inSubfolder}
						parentFolderId={parentFolderId}
						folders={folders}
						folderActions={folderActions}
						onSelectFolder={onSelectFolder}
					/>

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
				</div>
			}
		>
			<CanvasContextItems {...canvasActions} />
		</ContextMenu>
	);
}
