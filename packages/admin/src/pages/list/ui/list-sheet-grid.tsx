import { Checkbox, ContextMenu, Icon } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp } from "lucide-react";
import type { Entry, Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ColumnDef } from "../model/columns.ts";
import { extractCoverMediaId, extractPreviewLines } from "../model/rows.ts";
import { folderHref, useEntryItemDrag, useFolderDragAndDrop, useFolderDroppable } from "./list-dnd.tsx";
import {
	CanvasContextItems,
	type CanvasMenuActions,
	type EntryMenuActions,
	EntryMenuItems,
	EntryMoreMenu,
	type FolderMenuActions,
	FolderMenuItems,
	FolderMoreMenu,
} from "./list-menus.tsx";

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

function ParentFolderTile({
	collection,
	parentFolderId,
	onSelectFolder,
}: {
	collection: string;
	parentFolderId: string | null;
	onSelectFolder: (folderId: string | null) => void;
}) {
	const m = useMessages();
	const { setNodeRef, isOver } = useFolderDroppable("__parent__", parentFolderId);
	const href = folderHref(collection, parentFolderId);
	return (
		<article
			ref={setNodeRef}
			data-slot="sheet-parent-tile"
			data-drop-target={isOver || undefined}
			className="relative flex h-11 min-w-44 max-w-60 items-center gap-2.5 rounded-xl border border-border border-dashed bg-transparent px-3.5 text-muted transition-colors hover:border-control-ring hover:bg-hover hover:text-ink data-[drop-target]:border-focus data-[drop-target]:border-solid data-[drop-target]:bg-primary-soft"
		>
			<Icon icon={FolderUp} size="sm" />
			<a
				href={href}
				draggable={false}
				onClick={(event) => {
					event.preventDefault();
					onSelectFolder(parentFolderId);
				}}
				className="rounded-sm font-medium text-current text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
			>
				{m.list.parentFolder}
			</a>
		</article>
	);
}

function FolderSheetTile({
	collection,
	folder,
	actions,
}: {
	collection: string;
	folder: Folder;
	actions: FolderMenuActions;
}) {
	const { setNodeRef, listeners, isOver, isDragging, suppressClick } = useFolderDragAndDrop(folder);
	return (
		<ContextMenu
			trigger={
				<article
					ref={setNodeRef}
					data-slot="sheet-folder-tile"
					data-drop-target={isOver || undefined}
					data-dragging={isDragging || undefined}
					className="group/tile relative flex h-11 min-w-44 max-w-60 items-center justify-between gap-2 rounded-xl border border-border bg-fill ps-3.5 pe-2 transition-[border-color,background-color,box-shadow,opacity] duration-150 hover:bg-fill-hover data-[drop-target]:border-focus data-[popup-open]:border-primary data-[drop-target]:bg-primary-soft data-[popup-open]:bg-primary-soft data-[dragging]:opacity-40 data-[popup-open]:ring-2 data-[popup-open]:ring-primary/20"
					{...listeners}
				>
					<span className="flex min-w-0 items-center gap-2.5">
						<span className="shrink-0 text-muted">
							<Icon icon={FolderIcon} size="sm" />
						</span>
						<a
							href={folderHref(collection, folder.id)}
							draggable={false}
							onClick={(event) => {
								event.preventDefault();
								if (!suppressClick()) actions.onOpenFolder(folder.id);
							}}
							title={folder.name}
							className="truncate rounded-sm font-medium text-ink text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
						>
							{folder.name}
						</a>
					</span>
					<span
						onPointerDown={(event) => event.stopPropagation()}
						className="relative z-10 opacity-0 transition-opacity duration-150 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100"
					>
						<FolderMoreMenu folder={folder} actions={actions} />
					</span>
				</article>
			}
		>
			<FolderMenuItems folder={folder} kind="context" actions={actions} />
		</ContextMenu>
	);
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
					className="group/tile relative flex flex-col gap-2.5 data-[dragging]:opacity-40"
					{...listeners}
				>
					<div className="relative aspect-4/5 w-full overflow-hidden rounded-xl border border-border bg-surface-1 shadow-1 transition-[transform,border-color,box-shadow] duration-150 group-hover/tile:-translate-y-0.5 group-hover/tile:border-control-ring group-hover/tile:shadow-2 group-data-[popup-open]/tile:border-primary group-data-[state=selected]/tile:border-primary group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-primary/20 group-data-[state=selected]/tile:ring-2 group-data-[state=selected]/tile:ring-primary/20 motion-reduce:transition-none motion-reduce:group-hover/tile:translate-y-0">
						{coverUrl ? (
							<img src={coverUrl} alt="" draggable={false} className="h-full w-full object-cover" />
						) : (
							<div className="flex h-full flex-col gap-2.5 p-4 pt-5 text-start">
								<p className="m-0 line-clamp-2 break-keep font-semibold text-ink text-type-body leading-snug">
									{displayTitle}
								</p>
								<span aria-hidden="true" className="h-px w-7 shrink-0 bg-divider" />
								<div className="flex flex-1 flex-col gap-1.5 overflow-hidden">
									{previewLines.map((line, index) => (
										<p
											key={`${entry.id}-p-${index}`}
											className="m-0 line-clamp-3 break-keep text-muted text-type-caption leading-relaxed"
										>
											{line}
										</p>
									))}
								</div>
								<span
									aria-hidden="true"
									className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-surface-2 to-transparent"
								/>
							</div>
						)}
					</div>

					<div className="flex min-w-0 items-center justify-center gap-1.5 px-1 text-center">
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
										: "truncate rounded-sm font-medium text-ink text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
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

					{/* 호버 transform 스태킹 컨텍스트 바깥(z-10)에 두어 a::after 링크가 체크박스·… 클릭을 가로채지 않게 한다. */}
					<div
						className={`pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex items-center justify-between transition-[transform,opacity] duration-150 group-hover/tile:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover/tile:translate-y-0 ${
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
							<EntryMoreMenu displayTitle={displayTitle} entry={entry} status={status} actions={actions} />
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
	const hasFolderShelf = inSubfolder || folders.length > 0;

	return (
		<ContextMenu
			trigger={
				<div
					data-slot="list-sheet-grid"
					aria-busy={transitioning || undefined}
					inert={transitioning || undefined}
					className={
						transitioning
							? "pointer-events-none flex min-h-60 flex-1 flex-col gap-6 pt-1 opacity-60 transition-opacity duration-150"
							: "flex min-h-60 flex-1 flex-col gap-6 pt-1"
					}
				>
					{hasFolderShelf ? (
						<div data-slot="sheet-folder-shelf" className="flex flex-wrap items-center gap-2.5">
							{inSubfolder ? (
								<ParentFolderTile
									collection={collection}
									parentFolderId={parentFolderId}
									onSelectFolder={onSelectFolder}
								/>
							) : null}
							{folders.map((folder) => (
								<FolderSheetTile key={folder.id} collection={collection} folder={folder} actions={folderActions} />
							))}
						</div>
					) : null}

					<div className="grid grid-cols-[repeat(auto-fill,minmax(188px,1fr))] content-start gap-x-6 gap-y-8">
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
