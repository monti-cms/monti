import { Button, Checkbox, ContextMenu, Icon, Table, TableBody, TableHead, TableHeader, TableRow } from "@monti-cms/ui";
import { ArrowDown, ArrowUp } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import type { Entry } from "../../../data/types.ts";
import { FolderToggleRow } from "../../../entities/folder/ui/folder-table-rows.tsx";
import type { FolderListing } from "../../../entities/folder/ui/use-folder-collapse.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import {
	type AdminColumnDef,
	MAX_COL_PX,
	MIN_COL_PX,
	MIN_SAVED_COL_PX,
	useAdminDataTable,
	useResizableColumns,
} from "../../../shared/ui/data-table.tsx";
import { type ColumnDef, columnAlign, defaultColumnSize } from "../model/columns.ts";
import type { HeaderCheckState, RowStatus } from "../model/rows.ts";
import { ColumnFilterPopover } from "./list-column-controls.tsx";
import { ColumnsSettingsPopover } from "./list-columns-popover.tsx";
import type { FilterOption } from "./list-filter-options.tsx";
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
	/** 상위 폴더로 줄 · 보이는 하위 폴더 · 접기 토글. */
	folderListing: FolderListing;
	entries: readonly Entry[];
	selectedLocale: string;
	isMultilingual: boolean;
	selectedIds: ReadonlySet<string>;
	checkState: HeaderCheckState;
	sort: string;
	order: "asc" | "desc";
	statusFilter: readonly RowStatus[];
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
	onStatusFilterChange: (next: RowStatus[]) => void;
	onFieldFilterChange: (key: string, values: string[]) => void;
	onToggleColumn: (key: string) => void;
	onMoveColumn: (key: string, direction: -1 | 1) => void;
	onResizeColumns: (widths: Record<string, number>) => void;
	onResetColumnWidths: () => void;
	onResetColumns: () => void;
	onSelectFolder: (folderId: string | null) => void;
	/** 조회 전환 중(`isPlaceholderData`)이면 본문 행 조작을 막고 흐리게 표시한다. */
	transitioning?: boolean;
	/** 필터 결과가 없거나 하위 폴더가 비었을 때 표 머리(`<thead>`)와 폴더 줄은 유지한 채 아래쪽에 표시할 빈 상태 안내. */
	emptyState?: ReactNode;
}

function minWidthForColumn(col?: ColumnDef): number {
	if (col?.kind === "status") return 100;
	if (col?.kind === "created" || col?.kind === "updated") return 92;
	if (col?.kind === "title") return 120;
	return MIN_COL_PX;
}

/** `@tanstack/react-table` 기반 목록 표: 열 리사이즈 · 정렬 · 필터 · 폴더/상위 폴더 행 · 우클릭 메뉴를 통합한다. */
export function ListTable({
	collection,
	orderedColumns,
	visibleColumns,
	hiddenColumns,
	columnWidths,
	folderListing,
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
	const columnByKey = useMemo(() => new Map(visibleColumns.map((col) => [col.key, col])), [visibleColumns]);
	const resizableColumns = useMemo(
		() =>
			visibleColumns.map((col) => ({
				id: col.key,
				defaultSize: defaultColumnSize(col),
				minPx: minWidthForColumn(col),
			})),
		[visibleColumns],
	);
	const { tableWrapRef, columnSizing, getHeadProps } = useResizableColumns({
		columns: resizableColumns,
		savedWidths: columnWidths,
		onResize: onResizeColumns,
		onReset: onResetColumnWidths,
	});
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

	const table = useAdminDataTable({
		data: entries as Entry[],
		columns: tanstackColumns,
		getRowId: (entry) => entry.id,
		sorting,
		columnSizing,
	});

	const headers = table.getHeaderGroups()[0]?.headers ?? [];
	const titleColIndex = Math.max(
		0,
		visibleColumns.findIndex((col) => col.kind === "title"),
	);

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
									const align = columnAlign(col);
									return (
										<TableHead
											key={header.id}
											grow={col.kind === "title"}
											align={align}
											interactive={col.filterable || col.sortable}
											{...getHeadProps(index, m.list.resizeColumn(col.label))}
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
							{folderListing.inSubfolder ? (
								<ParentFolderTableRow
									collection={collection}
									parentFolderId={folderListing.parentFolderId}
									visibleColumns={visibleColumns}
									titleColIndex={titleColIndex}
									onOpenFolder={onSelectFolder}
								/>
							) : null}
							{folderListing.folders.map((folder) => (
								<FolderTableRow
									key={folder.id}
									collection={collection}
									folder={folder}
									visibleColumns={visibleColumns}
									titleColIndex={titleColIndex}
									actions={folderActions}
								/>
							))}
							{folderListing.toggle ? (
								<FolderToggleRow
									toggle={folderListing.toggle}
									columns={visibleColumns.map((col) => ({ key: col.key, grow: col.kind === "title" }))}
									nameColIndex={titleColIndex}
								/>
							) : null}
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
