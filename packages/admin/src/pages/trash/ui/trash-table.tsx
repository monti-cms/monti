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
} from "@monti-cms/ui";
import { File as FileIcon, FileText, Folder } from "lucide-react";
import { memo, type ReactNode } from "react";
import type { TrashItem } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { RowContextMenu } from "../../../shared/ui/bulk-context-menu.tsx";
import {
	type ActiveFilterChip,
	DataTableActiveFilters,
	SortColumnButton,
	useResizableColumns,
} from "../../../shared/ui/data-table.tsx";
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
	{ id: "name", defaultSize: 480, minPx: 160 },
	{ id: "kind", defaultSize: 120, minPx: 96 },
	{ id: "trashed_at", defaultSize: 130, minPx: 96 },
] as const;

const KIND_ICONS = {
	entry: FileText,
	folder: Folder,
	media: FileIcon,
} as const;

const TrashTableRow = memo(function TrashTableRow({
	item,
	selected,
	pending,
	actions,
	onToggleSelect,
}: {
	item: TrashItem;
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
				<TableRow selected={selected}>
					<TableCell compact>
						<Checkbox
							checked={selected}
							aria-label={m.trash.select(label)}
							onToggle={(checked, { shiftKey }) => onToggleSelect(item.id, checked, shiftKey)}
						/>
					</TableCell>
					<TableCell grow>
						<span className="flex min-w-0 items-center gap-2.5">
							<Icon icon={KIND_ICONS[item.kind]} size="sm" soft />
							<span
								className={hasName ? "min-w-0 truncate font-semibold" : "min-w-0 truncate text-ink-soft"}
								title={label}
							>
								{label}
							</span>
						</span>
					</TableCell>
					<TableCell>
						<span className="text-ink-soft">{m.trash.kinds[item.kind]}</span>
					</TableCell>
					<TableCell align="end">
						<span className="text-ink-soft tabular-nums">{m.format.date(item.trashed_at)}</span>
					</TableCell>
					<TableCell compact align="end">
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
