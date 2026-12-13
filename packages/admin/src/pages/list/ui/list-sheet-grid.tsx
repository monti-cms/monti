import { Checkbox, ContextMenu, Icon } from "@monti-cms/ui";
import { FileText } from "lucide-react";
import type { Entry, Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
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
		<ContextMenu
			trigger={
				<article
					ref={setNodeRef}
					data-slot="sheet-entry-tile"
					data-state={selected ? "selected" : undefined}
					data-dragging={isDragging || undefined}
					className="group/tile relative flex min-w-0 flex-col gap-2 data-[dragging]:opacity-40"
					{...listeners}
				>
					<div
						className={
							coverUrl
								? "relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-fill transition-[border-color,box-shadow] duration-150 group-hover/tile:border-control-ring group-hover/tile:shadow-1 group-data-[popup-open]/tile:border-primary group-data-[state=selected]/tile:border-primary group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-primary/20 group-data-[state=selected]/tile:ring-2 group-data-[state=selected]/tile:ring-primary/20 motion-reduce:transition-none"
								: "relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-subtle transition-[border-color,box-shadow] duration-150 group-hover/tile:border-control-ring group-hover/tile:shadow-1 group-data-[popup-open]/tile:border-primary group-data-[state=selected]/tile:border-primary group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-primary/20 group-data-[state=selected]/tile:ring-2 group-data-[state=selected]/tile:ring-primary/20 motion-reduce:transition-none"
						}
					>
						{coverUrl ? (
							<img src={coverUrl} alt="" draggable={false} className="h-full w-full object-cover" />
						) : previewLines.length > 0 ? (
							<div className="flex h-full w-full flex-col gap-1.5 overflow-hidden p-3.5 text-start">
								{previewLines.map((line, index) => (
									<p
										key={`${entry.id}-p-${index}`}
										className="m-0 line-clamp-2 break-keep text-label text-type-caption leading-relaxed"
									>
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
						)}
					</div>

					<div className="flex min-w-0 flex-col gap-0.5">
						<div className="flex min-w-0 items-center gap-1.5">
							<a
								href={`#/c/${encodeURIComponent(collection)}/${encodeURIComponent(entry.id)}`}
								draggable={false}
								onClick={(event) => {
									event.preventDefault();
									if (!suppressClick()) actions.onOpenEntry(entry);
								}}
								title={displayTitle}
								className={
									rawTitle.length === 0
										? "truncate rounded-sm font-normal text-muted text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
										: isFallback
											? "truncate rounded-sm font-normal text-label text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
											: "truncate rounded-sm font-semibold text-ink text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
								}
							>
								{displayTitle}
							</a>
							{isFallback ? (
								<span className="shrink-0 rounded-xs bg-fill px-1.5 py-0.5 font-mono text-muted text-type-caption">
									{sourceLocale.toUpperCase()}
								</span>
							) : null}
						</div>
						<span className="flex items-center gap-1.5 text-muted text-type-caption">
							<SheetStatusDot status={status} />
							<span className="truncate">{m.list.statusLabels[status]}</span>
						</span>
					</div>

					{/* 링크 a::after 바깥(z-10)에 두어 체크박스·… 클릭을 가로채지 않게 한다. */}
					<div
						className={`pointer-events-none absolute inset-x-2 top-2 z-10 flex items-center justify-between transition-opacity duration-150 motion-reduce:transition-none ${
							anySelected
								? "opacity-100"
								: "opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100 group-data-[state=selected]/tile:opacity-100"
						}`}
					>
						<span
							onPointerDown={(event) => event.stopPropagation()}
							className="pointer-events-auto inline-flex items-center justify-center rounded-md bg-surface-1/90 p-1 shadow-1 backdrop-blur-xs"
						>
							<Checkbox
								checked={selected}
								aria-label={m.list.select(displayTitle)}
								onCheckedChange={(checked) => onToggleSelect(entry.id, Boolean(checked))}
							/>
						</span>
						<span
							onPointerDown={(event) => event.stopPropagation()}
							className="pointer-events-auto inline-flex items-center justify-center rounded-md bg-surface-1/90 shadow-1 backdrop-blur-xs"
						>
							<EntryMoreMenu displayTitle={displayTitle} entry={entry} status={status} actions={actions} size="xs" />
						</span>
					</div>
				</article>
			}
		>
			<EntryMenuItems entry={entry} status={status} kind="context" actions={actions} />
		</ContextMenu>
	);
}

/** Craft.do식 에디토리얼 문서 시트 그리드: 상단 컴팩트 폴더 선반 + 하단 4:5 에디토리얼 문서 시트. */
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

					<div className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] content-start gap-x-4 gap-y-5">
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
					</div>
				</div>
			}
		>
			<CanvasContextItems {...canvasActions} />
		</ContextMenu>
	);
}
