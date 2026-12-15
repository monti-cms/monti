import {
	Checkbox,
	ContextMenu,
	ContextMenuItem,
	Icon,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@monti-cms/ui";
import { File as FileIcon, Film, FolderPlus, Music } from "lucide-react";
import type { ReactNode } from "react";
import type { Folder, MediaItem } from "../../../data/types.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import {
	type FolderTableColumnSlot,
	ParentFolderRow,
	SharedFolderTableRow,
} from "../../../entities/folder/ui/folder-table-rows.tsx";
import {
	formatBytes,
	type MediaKind,
	type MediaOrder,
	type MediaSort,
	mediaFolderHref,
	mediaKindLabel,
} from "../../../entities/media/model/media-file.ts";
import { mediaKindOptionLabel } from "../../../entities/media/model/media-kind.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type ActiveFilterChip, DataTableActiveFilters, useResizableColumns } from "../../../shared/ui/data-table.tsx";
import {
	type MediaFileMenuActions,
	MediaFileMenuItems,
	MediaFileMoreMenu,
	MediaKindColumnFilter,
	MediaSortColumnButton,
	mediaFileHref,
} from "./media-menus.tsx";

const MEDIA_TABLE_COLUMNS: readonly FolderTableColumnSlot[] = [
	{ key: "filename", grow: true },
	{ key: "kind" },
	{ key: "size" },
	{ key: "created_at" },
];

const MEDIA_RESIZABLE_COLUMNS = [
	{ id: "filename", defaultSize: 420, minPx: 140 },
	{ id: "kind", defaultSize: 120, minPx: 96 },
	{ id: "size", defaultSize: 110, minPx: 84 },
	{ id: "created_at", defaultSize: 110, minPx: 92 },
] as const;

export interface MediaTableProps {
	currentFolderId: string | null;
	inSubfolder: boolean;
	parentFolderId: string | null;
	folders: readonly Folder[];
	items: readonly MediaItem[];
	activeFileId?: string;
	selectedIds: ReadonlySet<string>;
	kind: MediaKind | "all";
	sort: MediaSort;
	order: MediaOrder;
	columnWidths?: Readonly<Record<string, number>>;
	pending?: boolean;
	transitioning?: boolean;
	emptyState?: ReactNode;
	folderActions: FolderMenuActions & { onOpenParent: (folderId: string | null) => void };
	fileActions: MediaFileMenuActions;
	onCreateFolder: () => void;
	onSelectKind: (kind: MediaKind | "all") => void;
	onSelectSort: (sort: MediaSort, order: MediaOrder) => void;
	onResizeColumns: (widths: Record<string, number>) => void;
	onResetColumnWidths: () => void;
	onToggleSelect: (id: string, checked: boolean) => void;
	onToggleSelectAll: (checked: boolean) => void;
}

function rowIconOf(mimeType: string) {
	if (mimeType.startsWith("video/")) return Film;
	if (mimeType.startsWith("audio/")) return Music;
	return FileIcon;
}

/** 미디어 목록(표) 보기: 표 상단 폴더 행 + 열 헤더 종류 필터·정렬 + 파일 행 우클릭/더보기 메뉴 통일. */
export function MediaTable({
	currentFolderId,
	inSubfolder,
	parentFolderId,
	folders,
	items,
	activeFileId,
	selectedIds,
	kind,
	sort,
	order,
	columnWidths,
	pending = false,
	transitioning = false,
	emptyState,
	folderActions,
	fileActions,
	onCreateFolder,
	onSelectKind,
	onSelectSort,
	onResizeColumns,
	onResetColumnWidths,
	onToggleSelect,
	onToggleSelectAll,
}: MediaTableProps) {
	const m = useMessages();
	const { tableWrapRef, getHeadProps } = useResizableColumns({
		columns: MEDIA_RESIZABLE_COLUMNS,
		savedWidths: columnWidths,
		onResize: onResizeColumns,
		onReset: onResetColumnWidths,
	});

	const selectedCount = items.filter((item) => selectedIds.has(item.id)).length;
	const allChecked = items.length > 0 && selectedCount === items.length;
	const someChecked = selectedCount > 0 && selectedCount < items.length;

	const toggleSort = (target: MediaSort, defaultOrder: MediaOrder) => {
		onSelectSort(target, sort === target ? (order === "asc" ? "desc" : "asc") : defaultOrder);
	};

	const activeChips: ActiveFilterChip[] =
		kind !== "all"
			? [
					{
						id: "kind",
						label: m.media.kindFilter,
						value: mediaKindOptionLabel(m, kind),
						removeLabel: m.list.filterRemove(m.media.kindFilter),
						onRemove: () => onSelectKind("all"),
					},
				]
			: [];

	return (
		<ContextMenu
			trigger={
				<div data-slot="media-list-canvas" className="flex min-h-60 flex-1 flex-col pt-1">
					<DataTableActiveFilters
						chips={activeChips}
						clearAllLabel={m.list.filterClear}
						onClearAll={() => onSelectKind("all")}
					/>
					<div ref={tableWrapRef}>
						<Table layout="fixed">
							<TableHeader>
								<TableRow>
									<TableHead compact>
										<Checkbox
											checked={allChecked}
											indeterminate={someChecked}
											aria-label={m.media.selectAll}
											onCheckedChange={(checked) => onToggleSelectAll(Boolean(checked))}
										/>
									</TableHead>
									<TableHead
										grow
										interactive
										{...getHeadProps(0, m.list.resizeColumn(m.media.name))}
										aria-sort={sort === "filename" ? (order === "asc" ? "ascending" : "descending") : "none"}
									>
										<MediaSortColumnButton
											label={m.media.name}
											active={sort === "filename"}
											order={order}
											onClick={() => toggleSort("filename", "asc")}
										/>
									</TableHead>
									<TableHead interactive {...getHeadProps(1, m.list.resizeColumn(m.media.type))}>
										<MediaKindColumnFilter kind={kind} onSelectKind={onSelectKind} />
									</TableHead>
									<TableHead
										align="end"
										interactive
										{...getHeadProps(2, m.list.resizeColumn(m.media.size))}
										aria-sort={sort === "size" ? (order === "asc" ? "ascending" : "descending") : "none"}
									>
										<MediaSortColumnButton
											label={m.media.size}
											active={sort === "size"}
											order={order}
											onClick={() => toggleSort("size", "desc")}
										/>
									</TableHead>
									<TableHead
										align="end"
										interactive
										{...getHeadProps(3, m.list.resizeColumn(m.media.created))}
										aria-sort={sort === "created_at" ? (order === "asc" ? "ascending" : "descending") : "none"}
									>
										<MediaSortColumnButton
											label={m.media.created}
											active={sort === "created_at"}
											order={order}
											onClick={() => toggleSort("created_at", "desc")}
										/>
									</TableHead>
									<TableHead compact />
								</TableRow>
							</TableHeader>
							<TableBody aria-busy={transitioning || undefined} inert={transitioning || undefined}>
								{inSubfolder ? (
									<ParentFolderRow
										href={mediaFolderHref(parentFolderId)}
										parentFolderId={parentFolderId}
										columns={MEDIA_TABLE_COLUMNS}
										nameColIndex={0}
										onOpenFolder={folderActions.onOpenParent}
									/>
								) : null}
								{folders.map((folder) => (
									<SharedFolderTableRow
										key={folder.id}
										folder={folder}
										href={mediaFolderHref(folder.id)}
										columns={MEDIA_TABLE_COLUMNS}
										nameColIndex={0}
										actions={folderActions}
									/>
								))}
								{items.map((item) => {
									const selected = selectedIds.has(item.id);
									const active = activeFileId === item.id;
									const isImage = item.mime_type.startsWith("image/");
									const FallbackIcon = rowIconOf(item.mime_type);
									return (
										<ContextMenu
											key={item.id}
											trigger={
												<TableRow
													selected={selected || active}
													interactive
													onClick={() => fileActions.onOpenFile(item.id)}
												>
													<TableCell compact onClick={(event) => event.stopPropagation()}>
														<Checkbox
															checked={selected}
															aria-label={m.media.select(item.filename)}
															onCheckedChange={(checked) => onToggleSelect(item.id, Boolean(checked))}
														/>
													</TableCell>
													<TableCell grow>
														<span className="flex min-w-0 items-center gap-2.5">
															<span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-mark bg-fill text-ink-soft">
																{isImage ? (
																	<img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />
																) : (
																	<Icon icon={FallbackIcon} size="sm" />
																)}
															</span>
															<a
																href={mediaFileHref(currentFolderId, item.id)}
																onClick={(event) => {
																	event.stopPropagation();
																	if (
																		event.metaKey ||
																		event.ctrlKey ||
																		event.shiftKey ||
																		event.altKey ||
																		event.button !== 0
																	) {
																		return;
																	}
																	event.preventDefault();
																	fileActions.onOpenFile(item.id);
																}}
																title={item.filename}
																className="inline-flex min-h-6 min-w-0 items-center truncate rounded-mark font-semibold text-ink no-underline outline-none hover:underline focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-3 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24"
															>
																{item.filename}
															</a>
														</span>
													</TableCell>
													<TableCell>
														<span className="text-ink-soft">{mediaKindLabel(item.mime_type)}</span>
													</TableCell>
													<TableCell align="end">
														<span className="text-ink-soft tabular-nums">{formatBytes(item.size)}</span>
													</TableCell>
													<TableCell align="end">
														<span className="text-ink-soft tabular-nums">{m.format.date(item.created_at)}</span>
													</TableCell>
													<TableCell compact align="end" onClick={(event) => event.stopPropagation()}>
														<MediaFileMoreMenu item={item} actions={fileActions} disabled={pending} />
													</TableCell>
												</TableRow>
											}
										>
											<MediaFileMenuItems item={item} kind="context" disabled={pending} actions={fileActions} />
										</ContextMenu>
									);
								})}
							</TableBody>
						</Table>
					</div>
					{emptyState}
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
