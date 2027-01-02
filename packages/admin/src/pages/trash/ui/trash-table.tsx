import {
	Checkbox,
	ContextMenu,
	Icon,
	PageCanvas,
	Table,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Thumbnail,
} from "@monti-cms/ui";
import { File as FileIcon, Film, Folder, Image as ImageIcon, Music } from "lucide-react";
import { memo, type ReactNode } from "react";
import type { Schema, TrashItem } from "../../../data/types.ts";
import { collectionIconOf } from "../../../entities/schema/ui/collection-icon.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { DATE_COLUMN_FLOORS } from "../../../shared/lib/column-widths.ts";
import { RowContextMenu } from "../../../shared/ui/bulk-context-menu.tsx";
import {
	type ActiveFilterChip,
	DataTableActiveFilters,
	SortColumnButton,
	useResizableColumns,
} from "../../../shared/ui/data-table.tsx";
import { preventShiftTextSelect } from "../../../shared/ui/row-select.ts";
import { VirtualTableBody } from "../../../shared/ui/virtual-list.tsx";
import type { TrashKindFilter, TrashSortKey, TrashSortOrder } from "../model/trash-model.ts";
import {
	TrashKindColumnFilter,
	type TrashRowMenuActions,
	TrashRowMenuItems,
	TrashRowMoreMenu,
	trashKindOptionLabel,
} from "./trash-menus.tsx";

const TRASH_RESIZABLE_COLUMNS = [
	{ id: "name", defaultSize: 460, minPx: 160 },
	{ id: "kind", defaultSize: 140, minPx: 112 },
	{ id: "trashed_at", defaultSize: 130, ...DATE_COLUMN_FLOORS },
] as const;

function trashRowIcon(item: TrashItem, schema?: Schema) {
	if (item.kind === "folder") return Folder;
	if (item.kind === "entry") return collectionIconOf(item.scope, schema?.collections[item.scope]?.icon);
	if (item.mime_type.startsWith("image/")) return ImageIcon;
	if (item.mime_type.startsWith("video/")) return Film;
	if (item.mime_type.startsWith("audio/")) return Music;
	return FileIcon;
}

function TrashRowThumbnail({ item, schema }: { item: TrashItem; schema?: Schema }) {
	if (item.kind === "media" && item.mime_type.startsWith("image/") && item.url !== null) {
		return (
			<Thumbnail>
				<img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />
			</Thumbnail>
		);
	}
	return (
		<Thumbnail>
			<Icon icon={trashRowIcon(item, schema)} size="sm" />
		</Thumbnail>
	);
}

function trashKindCellLabel(m: Messages, item: TrashItem, schema?: Schema): string {
	if (item.kind === "media") return m.trash.kinds.media;
	if (item.kind === "folder") {
		if (item.scope === "media") return m.trash.mediaFolder;
		return m.trash.collectionFolder(schema?.collections[item.scope]?.label ?? item.scope);
	}
	return schema?.collections[item.scope]?.label ?? item.scope;
}

const TrashTableRow = memo(function TrashTableRow({
	item,
	schema,
	selected,
	pending,
	actions,
	onToggleSelect,
}: {
	item: TrashItem;
	schema?: Schema;
	selected: boolean;
	pending: boolean;
	actions: TrashRowMenuActions;
	onToggleSelect: (id: string, checked: boolean, shiftKey: boolean) => void;
}) {
	const m = useMessages();
	const trimmed = item.name?.trim() ?? "";
	const hasName = trimmed.length > 0;
	const label = hasName ? trimmed : m.trash.untitled;

	return (
		<ContextMenu
			trigger={
				<TableRow
					interactive
					selected={selected}
					onMouseDown={preventShiftTextSelect}
					onClick={(event) => {
						if (event.shiftKey) {
							event.preventDefault();
							window.getSelection()?.removeAllRanges();
						}
						onToggleSelect(item.id, !selected, event.shiftKey);
					}}
				>
					<TableCell compact onClick={(event) => event.stopPropagation()}>
						<Checkbox
							checked={selected}
							aria-label={m.trash.select(label)}
							onToggle={(checked, { shiftKey }) => onToggleSelect(item.id, checked, shiftKey)}
						/>
					</TableCell>
					<TableCell grow>
						<span className="flex min-w-0 items-center gap-2.5">
							<TrashRowThumbnail item={item} schema={schema} />
							<span
								className={hasName ? "min-w-0 truncate font-semibold" : "min-w-0 truncate text-ink-soft"}
								title={label}
							>
								{label}
							</span>
						</span>
					</TableCell>
					<TableCell>
						<span className="text-ink-soft">{trashKindCellLabel(m, item, schema)}</span>
					</TableCell>
					<TableCell align="end">
						<span className="text-ink-soft tabular-nums">{m.format.date(item.trashed_at)}</span>
					</TableCell>
					<TableCell compact align="end" onClick={(event) => event.stopPropagation()}>
						<TrashRowMoreMenu item={item} label={label} actions={actions} disabled={pending} />
					</TableCell>
				</TableRow>
			}
		>
			<RowContextMenu
				selected={selected}
				single={<TrashRowMenuItems item={item} kind="context" disabled={pending} actions={actions} />}
			/>
		</ContextMenu>
	);
});

export interface TrashTableProps {
	items: readonly TrashItem[];
	schema?: Schema;
	selectedIds: ReadonlySet<string>;
	kind: TrashKindFilter;
	sort: TrashSortKey;
	order: TrashSortOrder;
	columnWidths?: Readonly<Record<string, number>>;
	pending: boolean;
	emptyState?: ReactNode;
	rowActions: TrashRowMenuActions;
	onSelectKind: (kind: TrashKindFilter) => void;
	onSelectSort: (sort: TrashSortKey, order: TrashSortOrder) => void;
	onResizeColumns: (widths: Record<string, number>) => void;
	onResetColumnWidths: () => void;
	onToggleSelect: (id: string, checked: boolean, shiftKey: boolean) => void;
}

/** 휴지통 목록 표: 열 리사이즈 · 종류 필터 · 정렬 · 가상 스크롤 · 우클릭/더보기 메뉴. */
export function TrashTable({
	items,
	schema,
	selectedIds,
	kind,
	sort,
	order,
	columnWidths,
	pending,
	emptyState,
	rowActions,
	onSelectKind,
	onSelectSort,
	onResizeColumns,
	onResetColumnWidths,
	onToggleSelect,
}: TrashTableProps) {
	const m = useMessages();
	const { tableRef, getHeadProps } = useResizableColumns({
		columns: TRASH_RESIZABLE_COLUMNS,
		savedWidths: columnWidths,
		onResize: onResizeColumns,
		onReset: onResetColumnWidths,
	});

	const toggleSort = (target: TrashSortKey, defaultOrder: TrashSortOrder) => {
		onSelectSort(target, sort === target ? (order === "asc" ? "desc" : "asc") : defaultOrder);
	};

	const activeChips: ActiveFilterChip[] =
		kind !== "all"
			? [
					{
						id: "kind",
						label: m.trash.columns.kind,
						value: trashKindOptionLabel(m, kind),
						removeLabel: m.list.filterRemove(m.trash.columns.kind),
						onRemove: () => onSelectKind("all"),
					},
				]
			: [];

	return (
		<PageCanvas data-slot="trash-table-canvas">
			<DataTableActiveFilters
				chips={activeChips}
				clearAllLabel={m.list.filterClear}
				onClearAll={() => onSelectKind("all")}
			/>
			<Table ref={tableRef} layout="fixed" bleed>
				<TableHeader>
					<TableRow>
						<TableHead compact />
						<TableHead
							grow
							interactive
							{...getHeadProps(0, m.list.resizeColumn(m.trash.columns.name))}
							aria-sort={sort === "name" ? (order === "asc" ? "ascending" : "descending") : "none"}
						>
							<SortColumnButton
								label={m.trash.columns.name}
								active={sort === "name"}
								order={order}
								onClick={() => toggleSort("name", "asc")}
							/>
						</TableHead>
						<TableHead interactive {...getHeadProps(1, m.list.resizeColumn(m.trash.columns.kind))}>
							<TrashKindColumnFilter kind={kind} onSelectKind={onSelectKind} />
						</TableHead>
						<TableHead
							align="end"
							interactive
							{...getHeadProps(2, m.list.resizeColumn(m.trash.columns.trashed))}
							aria-sort={sort === "trashed_at" ? (order === "asc" ? "ascending" : "descending") : "none"}
						>
							<SortColumnButton
								label={m.trash.columns.trashed}
								active={sort === "trashed_at"}
								order={order}
								onClick={() => toggleSort("trashed_at", "desc")}
							/>
						</TableHead>
						<TableHead compact />
					</TableRow>
				</TableHeader>
				<VirtualTableBody rows={items} colSpan={TRASH_RESIZABLE_COLUMNS.length + 2} busy={false}>
					{(item) => (
						<TrashTableRow
							key={item.id}
							item={item}
							schema={schema}
							selected={selectedIds.has(item.id)}
							pending={pending}
							actions={rowActions}
							onToggleSelect={onToggleSelect}
						/>
					)}
				</VirtualTableBody>
			</Table>
			{emptyState ? <div className="flex flex-1 items-center justify-center py-12">{emptyState}</div> : null}
		</PageCanvas>
	);
}
