import { Button, Checkbox, ContextMenu, Icon, Menu } from "@monti-cms/ui";
import { Folder as FolderIcon, FolderUp, MoreHorizontal } from "lucide-react";
import { useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ColumnDef } from "../model/columns.ts";
import { extractCoverMediaId, extractPreviewLines, resolveRowStatus } from "../model/rows.ts";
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
	onDropEntriesOnFolder: (entryIds: string[], folderId: string | null) => void;
}

const PARENT_DROP_KEY = "__parent__";

/**
 * Craft.do식 에디토리얼 문서 시트 그리드:
 * - 상단 컴팩트 폴더 선반(상위 폴더 이동 + 하위 폴더 카드, 드래그 드롭 이동 지원)
 * - 하단 4:5 에디토리얼 문서 시트(커버 풀블리드 또는 미니어처 종이 페이지 미리보기, 평소 크롬 숨김, 바깥 제목 중앙정렬)
 */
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
	onDropEntriesOnFolder,
}: ListSheetGridProps) {
	const m = useMessages();
	const [draggingIds, setDraggingIds] = useState<string[]>([]);
	const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
	const anySelected = selectedIds.size > 0;
	const hasFolderShelf = inSubfolder || folders.length > 0;

	const parentHref = parentFolderId
		? `#/c/${encodeURIComponent(collection)}?folder=${encodeURIComponent(parentFolderId)}`
		: `#/c/${encodeURIComponent(collection)}`;

	return (
		<ContextMenu
			trigger={
				<div data-slot="list-sheet-grid" className="flex min-h-60 flex-1 flex-col gap-6 pt-1">
					{hasFolderShelf ? (
						<div data-slot="sheet-folder-shelf" className="flex flex-wrap items-center gap-2.5">
							{inSubfolder ? (
								<article
									data-slot="sheet-parent-tile"
									data-drop-target={dropTargetKey === PARENT_DROP_KEY || undefined}
									onDragOver={(event) => {
										event.preventDefault();
										if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
										setDropTargetKey(PARENT_DROP_KEY);
									}}
									onDragLeave={() => setDropTargetKey((cur) => (cur === PARENT_DROP_KEY ? null : cur))}
									onDrop={(event) => {
										event.preventDefault();
										setDropTargetKey(null);
										const ids = readDraggedEntryIds(event, draggingIds);
										setDraggingIds([]);
										if (ids.length > 0) onDropEntriesOnFolder(ids, parentFolderId);
									}}
									className="relative flex h-11 items-center gap-2.5 rounded-xl border border-divider border-dashed bg-surface-1 px-3.5 text-muted transition-colors hover:border-control-ring hover:bg-hover/60 hover:text-ink data-[drop-target]:border-focus data-[drop-target]:border-solid data-[drop-target]:bg-selected"
								>
									<Icon icon={FolderUp} size="sm" />
									<a
										href={parentHref}
										onClick={(event) => {
											event.preventDefault();
											onSelectFolder(parentFolderId);
										}}
										className="rounded-sm font-medium text-current text-type-menu no-underline outline-none after:absolute after:inset-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
									>
										{m.list.parentFolder}
									</a>
								</article>
							) : null}
							{folders.map((folder) => (
								<ContextMenu
									key={folder.id}
									trigger={
										<article
											data-slot="sheet-folder-tile"
											data-drop-target={dropTargetKey === folder.id || undefined}
											onDragOver={(event) => {
												event.preventDefault();
												if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
												setDropTargetKey(folder.id);
											}}
											onDragLeave={() => setDropTargetKey((cur) => (cur === folder.id ? null : cur))}
											onDrop={(event) => {
												event.preventDefault();
												setDropTargetKey(null);
												const ids = readDraggedEntryIds(event, draggingIds);
												setDraggingIds([]);
												if (ids.length > 0) onDropEntriesOnFolder(ids, folder.id);
											}}
											className="group/tile relative flex h-11 min-w-44 max-w-60 items-center justify-between gap-2 rounded-xl border border-border/80 bg-surface-1 ps-3.5 pe-2 transition-all hover:border-control-ring hover:bg-hover/50 data-[drop-target]:border-focus data-[popup-open]:border-control-ring data-[drop-target]:bg-selected data-[popup-open]:bg-selected"
										>
											<span className="flex min-w-0 items-center gap-2.5">
												<span className="shrink-0 text-muted">
													<Icon icon={FolderIcon} size="sm" />
												</span>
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
											</span>
											<span className="relative z-10 opacity-0 transition-opacity duration-150 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100">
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
											</span>
										</article>
									}
								>
									<FolderMenuItems folder={folder} kind="context" actions={folderActions} />
								</ContextMenu>
							))}
						</div>
					) : null}

					<div className="grid grid-cols-2 content-start gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
						{entries.map((entry) => {
							const selected = selectedIds.has(entry.id);
							const rawTitle = titleOf(entry).trim();
							const displayTitle = rawTitle.length > 0 ? rawTitle : m.list.untitled;
							const { status, isFallback, sourceLocale } = resolveRowStatus(entry, selectedLocale);
							const coverId = extractCoverMediaId(entry, columns);
							const coverUrl = coverId ? mediaLookup.get(coverId) : undefined;
							const previewLines = coverUrl ? [] : extractPreviewLines(entry);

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
												setDropTargetKey(null);
											}}
											className="group/tile relative flex flex-col gap-2.5"
										>
											<div className="relative aspect-4/5 w-full overflow-hidden rounded-xl border border-border/80 bg-surface-2 shadow-1 transition-all duration-150 group-hover/tile:-translate-y-0.5 group-hover/tile:border-control-ring group-hover/tile:shadow-2 group-data-[popup-open]/tile:border-ink group-data-[state=selected]/tile:border-ink group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-ink/15 group-data-[state=selected]/tile:ring-2 group-data-[state=selected]/tile:ring-ink/15">
												{coverUrl ? (
													<img src={coverUrl} alt="" className="h-full w-full object-cover" />
												) : (
													<div className="flex h-full flex-col gap-2.5 p-4 pt-5 text-start">
														<p className="m-0 line-clamp-2 font-semibold text-ink text-type-label leading-snug">
															{displayTitle}
														</p>
														<span aria-hidden="true" className="h-px w-7 shrink-0 bg-divider" />
														<div className="flex flex-1 flex-col gap-1.5 overflow-hidden">
															{previewLines.map((line, index) => (
																<p
																	key={`${entry.id}-p-${index}`}
																	className="m-0 line-clamp-3 text-muted text-type-caption leading-relaxed"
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

												<div
													className={`absolute inset-x-2.5 top-2.5 z-10 flex items-center justify-between transition-opacity duration-150 ${
														anySelected
															? "opacity-100"
															: "opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100 group-data-[state=selected]/tile:opacity-100"
													}`}
												>
													<span className="inline-flex items-center justify-center rounded-md bg-surface-2/90 p-1 shadow-1 backdrop-blur-xs">
														<Checkbox
															checked={selected}
															aria-label={m.list.select(displayTitle)}
															onCheckedChange={(checked) => onToggleSelect(entry.id, Boolean(checked))}
														/>
													</span>
													<span className="inline-flex items-center justify-center rounded-full bg-surface-2/90 shadow-1 backdrop-blur-xs">
														<Menu
															align="end"
															trigger={
																<Button
																	variant="quiet"
																	size="sm"
																	iconOnly
																	aria-label={`${displayTitle} ${m.list.more}`}
																>
																	<Icon icon={MoreHorizontal} size="sm" />
																</Button>
															}
														>
															<EntryMenuItems entry={entry} status={status} kind="menu" actions={entryActions} />
														</Menu>
													</span>
												</div>
											</div>

											<div className="flex min-w-0 items-center justify-center gap-1.5 px-1 text-center">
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
											</div>
										</article>
									}
								>
									<EntryMenuItems entry={entry} status={status} kind="context" actions={entryActions} />
								</ContextMenu>
							);
						})}
					</div>
				</div>
			}
		>
			<CanvasContextItems {...canvasActions} />
		</ContextMenu>
	);
}
