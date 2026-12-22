import {
	Button,
	Checkbox,
	ContextMenu,
	Icon,
	PageCanvas,
	Table,
	TableBody,
	TableHead,
	TableHeader,
	TableRow,
} from "@monti-cms/ui";
import { ArrowDown, ArrowUp } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import type { Entry } from "../../../data/types.ts";
import type { FolderListing } from "../../../entities/folder/model/shelf.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { MIN_COL_PX } from "../../../shared/lib/column-widths.ts";
import { useResizableColumns } from "../../../shared/ui/data-table.tsx";
import { type ColumnDef, columnAlign, defaultColumnSize } from "../model/columns.ts";
import { type HeaderCheckState, isOutdated, type RowStatus } from "../model/rows.ts";
import { ColumnFilterPopover } from "./list-column-controls.tsx";
import { ColumnsSettingsPopover } from "./list-columns-popover.tsx";
import type { FilterOption } from "./list-filter-options.tsx";
import { CanvasContextItems, type CanvasMenuActions, type EntryMenuActions } from "./list-menus.tsx";
import { EntryTableRow, FolderTableRow, ParentFolderTableRow } from "./list-table-rows.tsx";

export interface ListTableProps {
	collection: string;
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
	checkState: HeaderCheckState;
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
	/** 표 끝의 이어 불러오기. */
	loadMore?: ReactNode;
}

/** 열의 최소 폭(`minPx`)과, 최소 폭의 합도 안 들어가는 좁은 표에서 지킬 폭(`fitPx`: 상태 · 날짜는 값 전체, 제목은 `원문 바뀜` 표시). */
function columnFloors({ kind }: ColumnDef): { minPx: number; fitPx?: number } {
	if (kind === "status") return { minPx: 100, fitPx: 92 };
	if (kind === "created" || kind === "updated") return { minPx: 92, fitPx: 64 };
	if (kind === "title") return { minPx: 152, fitPx: 104 };
	return { minPx: MIN_COL_PX };
}

/** 목록 표: 열 리사이즈 · 정렬 · 필터 · 폴더/상위 폴더 행 · 우클릭 메뉴를 통합한다. */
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
	outdatedCounts,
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
	loadMore,
}: ListTableProps) {
	const m = useMessages();
	const resizableColumns = useMemo(
		() =>
			visibleColumns.map((col) => ({
				id: col.key,
				defaultSize: defaultColumnSize(col),
				...columnFloors(col),
			})),
		[visibleColumns],
	);
	const { tableWrapRef, getHeadProps } = useResizableColumns({
		columns: resizableColumns,
		savedWidths: columnWidths,
		onResize: onResizeColumns,
		onReset: onResetColumnWidths,
	});

	return (
		<ContextMenu
			trigger={
				<PageCanvas>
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
													col.sortable
														? isSorted
															? order === "asc"
																? "ascending"
																: "descending"
															: "none"
														: undefined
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
							<TableBody aria-busy={transitioning || undefined} inert={transitioning || undefined}>
								{folderListing.inSubfolder ? (
									<ParentFolderTableRow
										collection={collection}
										parentFolderId={folderListing.parentFolderId}
										columnCount={visibleColumns.length}
										onOpenFolder={onSelectFolder}
									/>
								) : null}
								{folderListing.folders.map((folder) => (
									<FolderTableRow
										key={folder.id}
										collection={collection}
										folder={folder}
										columnCount={visibleColumns.length}
										actions={folderActions}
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
										outdated={isOutdated(entry, selectedLocale, outdatedCounts)}
										actions={entryActions}
										onToggleSelect={onToggleSelect}
									/>
								))}
							</TableBody>
						</Table>
						{emptyState ? <div className="flex flex-1 items-center justify-center py-16">{emptyState}</div> : null}
						{loadMore}
					</div>
				</PageCanvas>
			}
		>
			<CanvasContextItems {...canvasActions} />
		</ContextMenu>
	);
}
