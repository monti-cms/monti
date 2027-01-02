import { Button, ContextMenu, Icon, PageCanvas, Table, TableHead, TableHeader, TableRow } from "@monti-cms/ui";
import { ArrowDown, ArrowUp } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import type { Entry, Schema } from "../../../data/types.ts";
import { type FolderListing, listingRows } from "../../../entities/folder/model/shelf.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { DATE_COLUMN_FLOORS, MIN_COL_PX } from "../../../shared/lib/column-widths.ts";
import { useResizableColumns } from "../../../shared/ui/data-table.tsx";
import { VirtualTableBody } from "../../../shared/ui/virtual-list.tsx";
import { type ColumnDef, columnAlign, defaultColumnSize } from "../model/columns.ts";
import { isOutdated, type RowStatus } from "../model/rows.ts";
import { ColumnFilterPopover } from "./list-column-controls.tsx";
import { ColumnsSettingsPopover } from "./list-columns-popover.tsx";
import type { FilterOption } from "./list-filter-options.tsx";
import { CanvasCreateItems, type CanvasMenuActions, type EntryMenuActions } from "./list-menus.tsx";
import { EntryTableRow, FolderTableRow, ParentFolderTableRow } from "./list-table-rows.tsx";

export interface ListTableProps {
	collection: string;
	schema?: Schema;
	orderedColumns: readonly ColumnDef[];
	visibleColumns: readonly ColumnDef[];
	hiddenColumns: ReadonlySet<string>;
	columnWidths?: Readonly<Record<string, number>>;
	/** 상위 폴더로 줄 · 하위 폴더. */
	folderListing: FolderListing;
	entries: readonly Entry[];
	selectedLocale: string;
	isMultilingual: boolean;
	selectedIds: ReadonlySet<string>;
	sort: string;
	order: "asc" | "desc";
	statusFilter: readonly RowStatus[];
	fieldFilters: Record<string, readonly string[]>;
	filterOptions: Record<string, readonly FilterOption[]>;
	relationLookup: Record<string, ReadonlyMap<string, string>>;
	/** 글마다 원문이 바뀐 항목 수. 아직 모르거나 못 읽었으면 없다. */
	outdatedCounts?: ReadonlyMap<string, number>;
	canvasActions: CanvasMenuActions;
	folderActions: FolderMenuActions;
	entryActions: EntryMenuActions;
	onToggleSelect: (id: string, checked: boolean, shiftKey: boolean) => void;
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
	/** 표 끝의 이어 불러오기. */
	loadMore?: ReactNode;
}

/** 열의 최소 폭(`minPx`)과, 최소 폭의 합도 안 들어가는 좁은 표에서 지킬 폭(`fitPx`: 상태 · 날짜의 값 전체). 다국어 목록의 상태는 `발행됨 · 원문 바뀜`까지 선다. */
function columnFloors({ kind, fieldType }: ColumnDef, isMultilingual: boolean): { minPx: number; fitPx?: number } {
	if (kind === "status") return isMultilingual ? { minPx: 168, fitPx: 168 } : { minPx: 112, fitPx: 108 };
	if (kind === "created" || kind === "updated" || fieldType === "date") return DATE_COLUMN_FLOORS;
	if (kind === "title") return { minPx: 120 };
	return { minPx: MIN_COL_PX };
}

/** 목록 표: 열 리사이즈 · 정렬 · 필터 · 폴더/상위 폴더 행 · 우클릭 메뉴를 통합한다. */
export function ListTable({
	collection,
	schema,
	orderedColumns,
	visibleColumns,
	hiddenColumns,
	columnWidths,
	folderListing,
	entries,
	selectedLocale,
	isMultilingual,
	selectedIds,
	sort,
	order,
	statusFilter,
	fieldFilters,
	filterOptions,
	relationLookup,
	outdatedCounts,
	canvasActions,
	folderActions,
	entryActions,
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
	loadMore,
}: ListTableProps) {
	const m = useMessages();
	const resizableColumns = useMemo(
		() =>
			visibleColumns.map((col) => ({
				id: col.key,
				defaultSize: defaultColumnSize(col, isMultilingual),
				...columnFloors(col, isMultilingual),
			})),
		[visibleColumns, isMultilingual],
	);
	const { tableRef, getHeadProps } = useResizableColumns({
		columns: resizableColumns,
		savedWidths: columnWidths,
		onResize: onResizeColumns,
		onReset: onResetColumnWidths,
	});

	const folderColumns = useMemo(
		() => ({
			columnKeys: visibleColumns.map((col) => col.key),
			titleKey: visibleColumns.find((col) => col.kind === "title")?.key ?? "",
		}),
		[visibleColumns],
	);
	const rows = useMemo(() => listingRows(folderListing, entries), [folderListing, entries]);

	return (
		<ContextMenu
			trigger={
				<PageCanvas data-slot="list-table-canvas">
					<Table ref={tableRef} layout="fixed" bleed>
						<TableHeader>
							<TableRow>
								<TableHead compact />
								{visibleColumns.map((col, index) => {
									const isSorted = sort === col.key;
									const align = columnAlign(col);
									return (
										<TableHead
											key={col.key}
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
													<span className="min-w-0 truncate">{col.label}</span>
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
						<VirtualTableBody rows={rows} colSpan={visibleColumns.length + 2} busy={transitioning}>
							{(row) =>
								row.kind === "parent" ? (
									<ParentFolderTableRow
										key="parent"
										collection={collection}
										parentFolderId={row.parentFolderId}
										{...folderColumns}
										onOpenFolder={onSelectFolder}
									/>
								) : row.kind === "folder" ? (
									<FolderTableRow
										key={row.folder.id}
										collection={collection}
										folder={row.folder}
										{...folderColumns}
										selected={selectedIds.has(row.folder.id)}
										onToggleSelect={onToggleSelect}
										actions={folderActions}
									/>
								) : (
									<EntryTableRow
										key={row.item.id}
										collection={collection}
										entry={row.item}
										schema={schema}
										visibleColumns={visibleColumns}
										selectedLocale={selectedLocale}
										selected={selectedIds.has(row.item.id)}
										relationLookup={relationLookup}
										outdated={isOutdated(row.item, selectedLocale, outdatedCounts)}
										actions={entryActions}
										onToggleSelect={onToggleSelect}
									/>
								)
							}
						</VirtualTableBody>
					</Table>
					{emptyState ? <div className="flex flex-1 items-center justify-center py-16">{emptyState}</div> : null}
					{loadMore}
				</PageCanvas>
			}
		>
			<CanvasCreateItems kind="context" {...canvasActions} />
		</ContextMenu>
	);
}
