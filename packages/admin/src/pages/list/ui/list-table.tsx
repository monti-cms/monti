import { Button, Checkbox, ContextMenu, Icon, Table, TableBody, TableHead, TableHeader, TableRow } from "@monti-cms/ui";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import type { Entry, Folder } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { ColumnDef } from "../model/columns.ts";
import type { HeaderCheckState, RowStatus } from "../model/rows.ts";
import { ColumnFilterPopover, ColumnsSettingsPopover, type FilterOption } from "./list-column-controls.tsx";
import {
	CanvasContextItems,
	type CanvasMenuActions,
	type EntryMenuActions,
	type FolderMenuActions,
} from "./list-menus.tsx";
import { EntryTableRow, FolderTableRow } from "./list-table-rows.tsx";

export interface ListTableProps {
	collection: string;
	orderedColumns: readonly ColumnDef[];
	visibleColumns: readonly ColumnDef[];
	hiddenColumns: ReadonlySet<string>;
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
	onResetColumns: () => void;
	onDropEntriesOnFolder: (entryIds: string[], folderId: string) => void;
}

/** Finder식 무테두리 목록 표: 폴더 행(제목 열 시작선 정렬) · 글 행 · 열 헤더 필터/정렬 · 열 설정 · 우클릭 메뉴. */
export function ListTable({
	collection,
	orderedColumns,
	visibleColumns,
	hiddenColumns,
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
	onResetColumns,
	onDropEntriesOnFolder,
}: ListTableProps) {
	const m = useMessages();
	const [draggingIds, setDraggingIds] = useState<string[]>([]);
	const titleColIndex = Math.max(
		0,
		visibleColumns.findIndex((col) => col.kind === "title"),
	);

	return (
		<ContextMenu
			trigger={
				<div data-slot="list-table-canvas" className="min-h-60 flex-1">
					<Table>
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
								{visibleColumns.map((col) => {
									const isSorted = sort === col.key;
									return (
										<TableHead
											key={col.key}
											grow={col.kind === "title"}
											align={col.kind === "updated" ? "end" : "start"}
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
