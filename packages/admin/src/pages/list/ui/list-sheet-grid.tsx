import { Button, Checkbox, ContextMenu, Icon, Menu, StatusDot } from "@monti-cms/ui";
import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ColumnDef } from "../model/columns.ts";
import { extractExcerpt, resolveRowStatus } from "../model/rows.ts";
import {
	CanvasContextItems,
	type CanvasMenuActions,
	type EntryMenuActions,
	EntryMenuItems,
	type FolderMenuActions,
	FolderMenuItems,
} from "./list-menus.tsx";
import { readDraggedEntryIds, writeDraggedEntryIds } from "./list-table-rows.tsx";

export interface ListSheetGridProps {
	collection: string;
	folders: readonly Folder[];
	entries: readonly Entry[];
	columns: readonly ColumnDef[];
	selectedLocale: string;
	selectedIds: ReadonlySet<string>;
	relationLookup: Record<string, ReadonlyMap<string, string>>;
	canvasActions: CanvasMenuActions;
	folderActions: FolderMenuActions;
	entryActions: EntryMenuActions;
	onToggleSelect: (id: string, checked: boolean) => void;
	onDropEntriesOnFolder: (entryIds: string[], folderId: string) => void;
}

function entryChipLabels(
	entry: Entry,
	columns: readonly ColumnDef[],
	relationLookup: Record<string, ReadonlyMap<string, string>>,
): string[] {
	const chips: string[] = [];
	for (const col of columns) {
		if (col.fieldType !== "relation" && col.fieldType !== "select") continue;
		const raw = entry.fields[col.key];
		if (raw === null || raw === undefined) continue;
		const vals = Array.isArray(raw) ? raw.map(String) : [String(raw)];
		const map = col.to ? relationLookup[col.to] : undefined;
		for (const val of vals) {
			const label = map?.get(val) ?? val;
			if (label.trim().length > 0) chips.push(label);
			if (chips.length >= 3) return chips;
		}
	}
	return chips;
}

/** Finder · Apple Notes식 시트 그리드: 1쪽 폴더 실루엣 타일 + 4:3 종이 시트 타일(안쪽 상태·발췌·태그, 바깥 제목·수정일). */
export function ListSheetGrid({
	collection,
	folders,
	entries,
	columns,
	selectedLocale,
	selectedIds,
	relationLookup,
	canvasActions,
	folderActions,
	entryActions,
	onToggleSelect,
	onDropEntriesOnFolder,
}: ListSheetGridProps) {
	const m = useMessages();
	const [draggingIds, setDraggingIds] = useState<string[]>([]);
	const [dropFolderId, setDropFolderId] = useState<string | null>(null);
	return (
		<ContextMenu
			trigger={
				<div
					data-slot="list-sheet-grid"
					className="grid min-h-60 flex-1 grid-cols-2 content-start gap-x-5 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
				>
					{folders.map((folder) => {
						const isDropTarget = dropFolderId === folder.id;
						return (
							<ContextMenu
								key={folder.id}
								trigger={
									<article
										data-slot="sheet-folder-tile"
										data-drop-target={isDropTarget || undefined}
										onDragOver={(event) => {
											event.preventDefault();
											if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
											setDropFolderId(folder.id);
										}}
										onDragLeave={() => setDropFolderId((cur) => (cur === folder.id ? null : cur))}
										onDrop={(event) => {
											event.preventDefault();
											setDropFolderId(null);
											const ids = readDraggedEntryIds(event, draggingIds);
											setDraggingIds([]);
											if (ids.length > 0) onDropEntriesOnFolder(ids, folder.id);
										}}
										className="group/tile relative flex flex-col gap-2"
									>
										<div className="relative flex aspect-4/3 w-full items-center justify-center rounded-xl border border-transparent bg-hover/60 p-4 transition-colors group-hover/tile:bg-hover group-data-[drop-target]/tile:border-focus group-data-[popup-open]/tile:border-control-ring group-data-[drop-target]/tile:bg-selected group-data-[popup-open]/tile:bg-selected">
											<svg viewBox="0 0 120 92" className="h-18 w-24 text-control-ring" aria-hidden="true">
												<path
													d="M8 18C8 13.6 11.6 10 16 10H44L54 20H104C108.4 20 112 23.6 112 28V74C112 78.4 108.4 82 104 82H16C11.6 82 8 78.4 8 74V18Z"
													fill="currentColor"
													opacity="0.25"
												/>
												<path
													d="M8 28C8 24.7 10.7 22 14 22H106C109.3 22 112 24.7 112 28V74C112 78.4 108.4 82 104 82H16C11.6 82 8 78.4 8 74V28Z"
													fill="currentColor"
													opacity="0.45"
												/>
											</svg>
											<div className="absolute end-2 top-2 z-10">
												<Menu
													align="end"
													trigger={
														<Button variant="quiet" size="sm" iconOnly aria-label={`${folder.name} ${m.list.more}`}>
															<Icon icon={MoreHorizontal} size="sm" />
														</Button>
													}
												>
													<FolderMenuItems folder={folder} kind="menu" actions={folderActions} />
												</Menu>
											</div>
										</div>
										<div className="flex min-w-0 items-center justify-between gap-2 px-0.5">
											<a
												href={`#/c/${encodeURIComponent(collection)}?folder=${encodeURIComponent(folder.id)}`}
												onClick={(event) => {
													event.preventDefault();
													folderActions.onOpenFolder(folder.id);
												}}
												title={folder.name}
												className="truncate rounded-sm font-medium text-ink text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
											>
												{folder.name}
											</a>
										</div>
									</article>
								}
							>
								<FolderMenuItems folder={folder} kind="context" actions={folderActions} />
							</ContextMenu>
						);
					})}
					{entries.map((entry) => {
						const selected = selectedIds.has(entry.id);
						const rawTitle = titleOf(entry).trim();
						const displayTitle = rawTitle.length > 0 ? rawTitle : m.list.untitled;
						const { status, isFallback, sourceLocale } = resolveRowStatus(entry, selectedLocale);
						const excerpt = extractExcerpt(entry);
						const chips = entryChipLabels(entry, columns, relationLookup);
						return (
							<ContextMenu
								key={entry.id}
								trigger={
									<article
										data-slot="sheet-entry-tile"
										data-state={selected ? "selected" : undefined}
										draggable
										onDragStart={(event) => {
											const ids = selected && selectedIds.size > 0 ? [...selectedIds] : [entry.id];
											writeDraggedEntryIds(event, ids);
											setDraggingIds(ids);
										}}
										onDragEnd={() => {
											setDraggingIds([]);
											setDropFolderId(null);
										}}
										className="group/tile relative flex flex-col gap-2"
									>
										<div className="relative flex aspect-4/3 w-full flex-col gap-2 overflow-hidden rounded-xl border border-border bg-surface-1 p-3.5 transition-all group-hover/tile:border-control-ring group-data-[popup-open]/tile:border-ink group-data-[state=selected]/tile:border-ink group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-ink/15 group-data-[state=selected]/tile:ring-2 group-data-[state=selected]/tile:ring-ink/15">
											<div className="relative z-10 flex items-center justify-between gap-1.5">
												<StatusDot status={status} label={m.list.statusLabels[status]} />
												<div className="flex items-center gap-1 pe-2">
													<Menu
														align="end"
														trigger={
															<Button variant="quiet" size="sm" iconOnly aria-label={`${displayTitle} ${m.list.more}`}>
																<Icon icon={MoreHorizontal} size="sm" />
															</Button>
														}
													>
														<EntryMenuItems entry={entry} status={status} kind="menu" actions={entryActions} />
													</Menu>
													<Checkbox
														checked={selected}
														aria-label={m.list.select(displayTitle)}
														onCheckedChange={(checked) => onToggleSelect(entry.id, Boolean(checked))}
													/>
												</div>
											</div>
											{excerpt ? (
												<p className="m-0 line-clamp-3 flex-1 text-label text-type-caption leading-relaxed">
													{excerpt}
												</p>
											) : (
												<div className="flex-1" />
											)}
											{chips.length > 0 ? (
												<div className="flex flex-wrap gap-1">
													{chips.map((chip) => (
														<span
															key={chip}
															className="max-w-24 truncate rounded-xs bg-chip px-1.5 py-0.5 text-label text-type-caption"
														>
															{chip}
														</span>
													))}
												</div>
											) : null}
										</div>
										<div className="flex min-w-0 items-baseline justify-between gap-2 px-0.5">
											<span className="flex min-w-0 items-center gap-1.5">
												<a
													href={`#/c/${encodeURIComponent(collection)}/${encodeURIComponent(entry.id)}`}
													onClick={(event) => {
														event.preventDefault();
														entryActions.onOpenEntry(entry);
													}}
													title={displayTitle}
													className={
														rawTitle.length === 0
															? "truncate rounded-sm font-normal text-muted text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
															: isFallback
																? "truncate rounded-sm font-normal text-label text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
																: "truncate rounded-sm font-medium text-ink text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
													}
												>
													{displayTitle}
												</a>
												{isFallback ? (
													<span className="shrink-0 rounded-xs bg-chip px-1.5 py-0.5 font-mono text-muted text-type-caption">
														{sourceLocale.toUpperCase()}
													</span>
												) : null}
											</span>
											<span className="shrink-0 text-muted text-type-caption tabular-nums">
												{m.format.date(entry.updated_at)}
											</span>
										</div>
									</article>
								}
							>
								<EntryMenuItems entry={entry} status={status} kind="context" actions={entryActions} />
							</ContextMenu>
						);
					})}
				</div>
			}
		>
			<CanvasContextItems {...canvasActions} />
		</ContextMenu>
	);
}
