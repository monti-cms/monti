import { Button, Checkbox, ContextMenu, Icon, Table, TableBody, TableHead, TableHeader, TableRow } from "@monti-cms/ui";
import type { ColumnSizingState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp } from "lucide-react";
import { type ReactNode, useMemo, useRef } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import {
	type AdminColumnDef,
	computeAdjacentColumnWidths,
	computeColumnWidthPercents,
	useAdminDataTable,
	useTableAvailableWidth,
} from "../../../shared/ui/data-table.tsx";
import { type ColumnDef, defaultColumnSize } from "../model/columns.ts";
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
	onSortSelect: (key: string, order: "asc" | "desc" | null) => void;
	onStatusFilterChange: (next?: RowStatus) => void;
	onFieldFilterChange: (key: string, values: string[]) => void;
	onToggleColumn: (key: string) => void;
	onMoveColumn: (key: string, direction: -1 | 1) => void;
	onResizeColumns: (widths: Record<string, number>) => void;
	onResetColumnWidths: () => void;
	onResetColumns: () => void;
	onSelectFolder: (folderId: string | null) => void;
	/** 조회 전환 중(`isPlaceholderData`)이면 본문 행 조작을 막고 흐리게 표시한다. */
	transitioning?: boolean;
	/** 필터 결과가 비었을 때 표 머리(`<thead>`)는 유지한 채 아래쪽에 표시할 빈 상태 안내. */
	emptyState?: ReactNode;
}

const MIN_COL_PX = 80;
const MIN_SAVED_COL_PX = 20;
const MAX_COL_PX = 4000;

function minWidthForColumn(col?: ColumnDef): number {
	if (col?.kind === "status") return 100;
	if (col?.kind === "updated") return 92;
	if (col?.kind === "title") return 120;
	return MIN_COL_PX;
}

function sanitizeColumnSizing(saved?: Readonly<Record<string, number>>): ColumnSizingState {
	const result: ColumnSizingState = {};
	if (!saved) return result;
	for (const [key, val] of Object.entries(saved)) {
		if (typeof val === "number" && Number.isFinite(val) && val >= MIN_SAVED_COL_PX && val <= MAX_COL_PX) {
			result[key] = Math.round(val * 10) / 10;
		}
	}
	return result;
}

/** `@tanstack/react-table` 기반 목록 표: 열 리사이즈 · 정렬 · 필터 · 폴더/상위 폴더 행 · 우클릭 메뉴를 통합한다. */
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
	onSortSelect,
	onStatusFilterChange,
	onFieldFilterChange,
	onToggleColumn,
	onMoveColumn,
	onResizeColumns,
	onResetColumnWidths,
	onResetColumns,
	onSelectFolder,
	transitioning = false,
	emptyState,
}: ListTableProps) {
	const m = useMessages();
	const tableWrapRef = useRef<HTMLDivElement>(null);
	const resizeBaseRef = useRef<Record<string, number> | null>(null);
	const columnSizing = useMemo(() => sanitizeColumnSizing(columnWidths), [columnWidths]);
	const columnByKey = useMemo(() => new Map(visibleColumns.map((col) => [col.key, col])), [visibleColumns]);
	const tanstackColumns = useMemo<AdminColumnDef<Entry>[]>(
		() =>
			visibleColumns.map((col, idx) => ({
				id: col.key,
				size: defaultColumnSize(col),
				minSize: MIN_SAVED_COL_PX,
				maxSize: MAX_COL_PX,
				enableSorting: col.sortable,
				enableResizing: idx < visibleColumns.length - 1,
			})),
		[visibleColumns],
	);
	const sorting = useMemo(() => [{ id: sort, desc: order === "desc" }], [order, sort]);

	const visibleIds = useMemo(() => visibleColumns.map((col) => col.key), [visibleColumns]);
	const defaultSizes = useMemo(
		() => Object.fromEntries(visibleColumns.map((col) => [col.key, defaultColumnSize(col)])),
		[visibleColumns],
	);

	const table = useAdminDataTable({
		data: entries as Entry[],
		columns: tanstackColumns,
		getRowId: (entry) => entry.id,
		sorting,
		columnSizing,
	});

	const availablePx = useTableAvailableWidth(tableWrapRef);
	const headers = table.getHeaderGroups()[0]?.headers ?? [];
	const widthPercents = computeColumnWidthPercents(
		headers.map((header) => ({
			id: header.column.id,
			size: header.getSize(),
			minPx: minWidthForColumn(columnByKey.get(header.column.id)),
		})),
		availablePx,
	);
	const titleColIndex = Math.max(
		0,
		visibleColumns.findIndex((col) => col.kind === "title"),
	);

	const snapshotRenderedWidths = (): Record<string, number> => {
		const domHeads = tableWrapRef.current?.querySelectorAll("thead th[data-slot='table-head']") ?? [];
		// 첫 열(체크박스)과 마지막 열(열 설정)을 제외한 가변 열의 실제 화면 픽셀 너비를 측정한다.
		const snapshot: Record<string, number> = { ...columnSizing };
		for (let i = 0; i < visibleIds.length; i++) {
			const id = visibleIds[i];
			if (!id) continue;
			const measured = domHeads[i + 1]?.getBoundingClientRect().width;
			snapshot[id] =
				measured && measured > 0
					? Math.round(measured * 10) / 10
					: (columnSizing[id] ?? defaultSizes[id] ?? MIN_COL_PX);
		}
		return snapshot;
	};

	return (
		<ContextMenu
			trigger={
				<div ref={tableWrapRef} data-slot="list-table-canvas" className="flex min-h-60 flex-1 flex-col">
					<Table layout="fixed">
						<TableHeader>
							<TableRow>
								<TableHead compact>
									<Checkbox
										checked={checkState === "all"}
										indeterminate={checkState === "some"}
										disabled={transitioning}
										aria-label={m.list.selectAll}
										onCheckedChange={(checked) => onToggleSelectAll(Boolean(checked))}
									/>
								</TableHead>
								{headers.map((header, index) => {
									const col = columnByKey.get(header.column.id);
									if (!col) return null;
									const isSorted = sort === col.key;
									const isEnd = col.kind === "updated";
									const rightId = visibleIds[index + 1];
									const canResize = header.column.getCanResize() && rightId !== undefined;
									return (
										<TableHead
											key={header.id}
											grow={col.kind === "title"}
											align={isEnd ? "end" : "start"}
											interactive={col.filterable || col.sortable}
											widthPercent={widthPercents[header.column.id]}
											resizeLabel={m.list.resizeColumn(col.label)}
											onResizeStart={
												canResize
													? () => {
															resizeBaseRef.current = snapshotRenderedWidths();
														}
													: undefined
											}
											onResize={
												canResize
													? (deltaPx) => {
															const base = resizeBaseRef.current ?? snapshotRenderedWidths();
															onResizeColumns(
																computeAdjacentColumnWidths(
																	base,
																	header.column.id,
																	rightId,
																	deltaPx,
																	minWidthForColumn(col),
																	minWidthForColumn(columnByKey.get(rightId)),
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
													isSorted={isSorted}
													sortOrder={order}
													onSortSelect={onSortSelect}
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
						<TableBody aria-busy={transitioning || undefined} inert={transitioning || undefined}>
							{inSubfolder ? (
								<ParentFolderTableRow
									collection={collection}
									parentFolderId={parentFolderId}
									visibleColumns={visibleColumns}
									titleColIndex={titleColIndex}
									onOpenFolder={onSelectFolder}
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
								/>
							))}
							{table.getRowModel().rows.map((row) => {
								const entry = row.original;
								return (
									<EntryTableRow
										key={row.id}
										collection={collection}
										entry={entry}
										visibleColumns={visibleColumns}
										selectedLocale={selectedLocale}
										selected={selectedIds.has(entry.id)}
										selectedIds={selectedIds}
										relationLookup={relationLookup}
										actions={entryActions}
										onToggleSelect={onToggleSelect}
									/>
								);
							})}
						</TableBody>
					</Table>
					{emptyState ? <div className="flex flex-1 items-center justify-center py-16">{emptyState}</div> : null}
				</div>
			}
		>
			<CanvasContextItems {...canvasActions} />
		</ContextMenu>
	);
}
