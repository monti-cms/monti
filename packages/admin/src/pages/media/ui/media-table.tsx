import { Checkbox, ContextMenu, PageCanvas, Table, TableBody, TableHead, TableHeader, TableRow } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { MediaItem } from "../../../data/types.ts";
import type { FolderMenuActions } from "../../../entities/folder/ui/folder-menus.tsx";
import {
	type FolderTableColumnSlot,
	FolderToggleRow,
	ParentFolderRow,
	SharedFolderTableRow,
} from "../../../entities/folder/ui/folder-table-rows.tsx";
import type { FolderListing } from "../../../entities/folder/ui/use-folder-collapse.ts";
import {
	type MediaKind,
	type MediaOrder,
	type MediaSort,
	mediaFolderHref,
} from "../../../entities/media/model/media-file.ts";
import { mediaKindOptionLabel } from "../../../entities/media/model/media-kind.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type ActiveFilterChip, DataTableActiveFilters, useResizableColumns } from "../../../shared/ui/data-table.tsx";
import {
	MediaCanvasMenuItems,
	type MediaFileMenuActions,
	MediaKindColumnFilter,
	MediaSortColumnButton,
} from "./media-menus.tsx";
import { MediaFileRow } from "./media-table-row.tsx";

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
	/** 상위 폴더로 줄 · 보이는 하위 폴더 · 접기 토글. */
	folderListing: FolderListing;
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

/** 미디어 목록(표) 보기: 표 상단 폴더 행 + 열 헤더 종류 필터·정렬 + 파일 행 우클릭/더보기 메뉴 통일. */
export function MediaTable({
	currentFolderId,
	folderListing,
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
				<PageCanvas>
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
									{folderListing.inSubfolder ? (
										<ParentFolderRow
											href={mediaFolderHref(folderListing.parentFolderId)}
											parentFolderId={folderListing.parentFolderId}
											columns={MEDIA_TABLE_COLUMNS}
											nameColIndex={0}
											onOpenFolder={folderActions.onOpenParent}
										/>
									) : null}
									{folderListing.folders.map((folder) => (
										<SharedFolderTableRow
											key={folder.id}
											folder={folder}
											href={mediaFolderHref(folder.id)}
											columns={MEDIA_TABLE_COLUMNS}
											nameColIndex={0}
											actions={folderActions}
										/>
									))}
									{folderListing.toggle ? (
										<FolderToggleRow toggle={folderListing.toggle} columns={MEDIA_TABLE_COLUMNS} nameColIndex={0} />
									) : null}
									{items.map((item) => (
										<MediaFileRow
											key={item.id}
											item={item}
											currentFolderId={currentFolderId}
											selected={selectedIds.has(item.id)}
											active={activeFileId === item.id}
											pending={pending}
											fileActions={fileActions}
											onToggleSelect={onToggleSelect}
										/>
									))}
								</TableBody>
							</Table>
						</div>
						{emptyState}
					</div>
				</PageCanvas>
			}
		>
			<MediaCanvasMenuItems onCreateFolder={onCreateFolder} />
		</ContextMenu>
	);
}
