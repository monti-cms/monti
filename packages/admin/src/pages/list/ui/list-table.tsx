import { Button, Checkbox, ContextMenu, Icon, Table, TableBody, TableHead, TableHeader, TableRow } from "@monti-cms/ui";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type ColumnDef, resizeColumnPair, resolveColumnWidths } from "../model/columns.ts";
import type { HeaderCheckState, RowStatus } from "../model/rows.ts";
import { ColumnFilterPopover, ColumnsSettingsPopover, type FilterOption } from "./list-column-controls.tsx";
import {
	CanvasContextItems,
	type CanvasMenuActions,
	type EntryMenuActions,
	type FolderMenuActions,
} from "./list-menus.tsx";
import { EntryTableRow, FolderTableRow, ParentFolderTableRow } from "./list-table-rows.tsx";

export interface ListTableProps {
	collection: string;
	orderedColumns: readonly ColumnDef[];
	visibleColumns: readonly ColumnDef[];
	hiddenColumns: ReadonlySet<string>;
	columnWidths?: Readonly<Record<string, number>>;
	inSubfolder?: boolean;
	parentFolderId?: string | null;
	folders: readonly Folder[];
	entries: readonly Entry[];
	selectedLocale: string;
	isMultilingual: boolean;
	selectedIds: ReadonlySet<string>;
	checkState: HeaderCheckState;
	sort: string;
	order: "asc" | "desc";
	statusFilter?: RowStatus;
	fieldFilters: Record<string, readonly string[]>;
	filterOptions: Record<string, readonly FilterOption[]>;
	relationLookup: Record<string, ReadonlyMap<string, string>>;
	canvasActions: CanvasMenuActions;
	folderActions: FolderMenuActions;
	entryActions: EntryMenuActions;
	onToggleSelectAll: (checked: boolean) => void;
	onToggleSelect: (id: string, checked: boolean) => void;
	onSort: (key: string) => void;
	onStatusFilterChange: (next?: RowStatus) => void;
	onFieldFilterChange: (key: string, values: string[]) => void;
	onToggleColumn: (key: string) => void;
	onMoveColumn: (key: string, direction: -1 | 1) => void;
	onResizeColumns: (widths: Record<string, number>) => void;
	onResetColumnWidths: () => void;
	onResetColumns: () => void;
	onSelectFolder: (folderId: string | null) => void;
	onDropEntriesOnFolder: (entryIds: string[], folderId: string | null) => void;
}

/** Finder식 무테두리 목록 표: 폴더 행(제목 열 시작선 정렬) · 글 행 · 열 헤더 필터/정렬 · 열 설정 · 우클릭 메뉴. */
export function ListTable({
	collection,
	orderedColumns,
	visibleColumns,
	hiddenColumns,
	columnWidths,
	inSubfolder = false,
	parentFolderId = null,
	folders,
	entries,
	selectedLocale,
	isMultilingual,
	selectedIds,
	checkState,
	sort,
	order,
	statusFilter,
	fieldFilters,
	filterOptions,
	relationLookup,
	canvasActions,
	folderActions,
	entryActions,
	onToggleSelectAll,
	onToggleSelect,
	onSort,
	onStatusFilterChange,
	onFieldFilterChange,
	onToggleColumn,
	onMoveColumn,
	onResizeColumns,
	onResetColumnWidths,
	onResetColumns,
	onSelectFolder,
	onDropEntriesOnFolder,
}: ListTableProps) {
	const m = useMessages();
	const [draggingIds, setDraggingIds] = useState<string[]>([]);
	const widths = useMemo(() => resolveColumnWidths(visibleColumns, columnWidths), [visibleColumns, columnWidths]);
	const resizeSnapshotRef = useRef<Record<string, number>>(widths);
	const titleColIndex = Math.max(
		0,
		visibleColumns.findIndex((col) => col.kind === "title"),
	);

	return (
		<ContextMenu
			trigger={
				<div data-slot="list-table-canvas" className="min-h-60 flex-1">
					<Table layout="fixed" fixedColumnsWidth={88}>
						<TableHeader>
							<TableRow>
								<TableHead compact>
									<Checkbox
										checked={checkState === "all"}
										indeterminate={checkState === "some"}
										aria-label={m.list.selectAll}
										onCheckedChange={(checked) => onToggleSelectAll(Boolean(checked))}
									/>
								</TableHead>
								{visibleColumns.map((col, colIndex) => {
									const isSorted = sort === col.key;
									const isEnd = col.kind === "updated";
									const canResize = colIndex < visibleColumns.length - 1;
									return (
										<TableHead
											key={col.key}
											grow={col.kind === "title"}
											align={isEnd ? "end" : "start"}
											interactive={col.filterable || col.sortable}
											widthPercent={widths[col.key]}
											resizeLabel={m.list.resizeColumn(col.label)}
											onResizeStart={
												canResize
													? () => {
															resizeSnapshotRef.current = widths;
														}
													: undefined
											}
											onResize={
												canResize
													? (deltaPx, startWidth, nextStartWidth) => {
															onResizeColumns(
																resizeColumnPair(
																	visibleColumns,
																	resizeSnapshotRef.current,
																	colIndex,
																	deltaPx,
																	startWidth,
																	nextStartWidth,
																),
															);
														}
													: undefined
											}
											onResetWidth={canResize ? onResetColumnWidths : undefined}
											aria-sort={
												col.sortable ? (isSorted ? (order === "asc" ? "ascending" : "descending") : "none") : undefined
											}
										>
											{col.filterable ? (
												<ColumnFilterPopover
													column={col}
													isMultilingual={isMultilingual}
													statusValue={statusFilter}
													fieldValues={fieldFilters[col.key] ?? []}
													options={filterOptions[col.key] ?? []}
													onStatusChange={onStatusFilterChange}
													onFieldChange={onFieldFilterChange}
												/>
											) : col.sortable ? (
												<Button variant="quiet" size="xs" onClick={() => onSort(col.key)}>
													<span>{col.label}</span>
													{isSorted ? <Icon icon={order === "asc" ? ArrowUp : ArrowDown} size="sm" /> : null}
												</Button>
											) : (
												<span>{col.label}</span>
											)}
										</TableHead>
									);
								})}
								<TableHead compact align="end">
									<ColumnsSettingsPopover
										ordered={orderedColumns}
										hidden={hiddenColumns}
										onToggle={onToggleColumn}
										onMove={onMoveColumn}
										onReset={onResetColumns}
									/>
								</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{inSubfolder ? (
								<ParentFolderTableRow
									collection={collection}
									parentFolderId={parentFolderId}
									visibleColumns={visibleColumns}
									titleColIndex={titleColIndex}
									draggingIds={draggingIds}
									onOpenFolder={onSelectFolder}
									onDropEntries={(entryIds, targetId) => {
										setDraggingIds([]);
										onDropEntriesOnFolder(entryIds, targetId);
									}}
								/>
							) : null}
							{folders.map((folder) => (
								<FolderTableRow
									key={folder.id}
									collection={collection}
									folder={folder}
									visibleColumns={visibleColumns}
									titleColIndex={titleColIndex}
									actions={folderActions}
									draggingIds={draggingIds}
									onDropEntries={(entryIds, folderId) => {
										setDraggingIds([]);
										onDropEntriesOnFolder(entryIds, folderId);
									}}
								/>
							))}
							{entries.map((entry) => (
								<EntryTableRow
									key={entry.id}
									collection={collection}
									entry={entry}
									visibleColumns={visibleColumns}
									selectedLocale={selectedLocale}
									selected={selectedIds.has(entry.id)}
									selectedIds={selectedIds}
									relationLookup={relationLookup}
									actions={entryActions}
									onToggleSelect={onToggleSelect}
									onDragStartEntries={setDraggingIds}
									onDragEndEntries={() => setDraggingIds([])}
								/>
							))}
						</TableBody>
					</Table>
				</div>
			}
		>
			<CanvasContextItems {...canvasActions} />
		</ContextMenu>
	);
}
