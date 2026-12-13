import { Button, Chip } from "@monti-cms/ui";
import {
	type ColumnDef,
	type ColumnSizingState,
	columnResizingFeature,
	columnSizingFeature,
	type Header,
	type OnChangeFn,
	type RowData,
	rowSortingFeature,
	type SortingState,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";

const adminTableFeatures = tableFeatures({
	columnSizingFeature,
	columnResizingFeature,
	rowSortingFeature,
});

export type AdminTableFeatures = typeof adminTableFeatures;
export type AdminColumnDef<TData extends RowData> = ColumnDef<AdminTableFeatures, TData, unknown>;

export interface ActiveFilterChip {
	id: string;
	label: string;
	value: string;
	removeLabel: string;
	onRemove: () => void;
}

export interface DataTableActiveFiltersProps {
	chips: readonly ActiveFilterChip[];
	clearAllLabel: string;
	onClearAll: () => void;
}

/** 표 위에 서는 전용 활성 필터 칩 바. 선택한 모든 값을 잘림 없이 보여 주고 개별 `×`와 `모두 지우기`로 해제한다. */
export function DataTableActiveFilters({ chips, clearAllLabel, onClearAll }: DataTableActiveFiltersProps) {
	if (chips.length === 0) return null;
	return (
		<div data-slot="data-table-active-filters" className="flex flex-wrap items-center gap-2 pb-2.5">
			{chips.map((chip) => (
				<Chip key={chip.id} onRemove={chip.onRemove} removeLabel={chip.removeLabel}>
					<span className="text-muted">{chip.label}</span>
					<span className="text-muted">·</span>
					<span>{chip.value}</span>
				</Chip>
			))}
			<Button variant="quiet" size="sm" onClick={onClearAll}>
				{clearAllLabel}
			</Button>
		</div>
	);
}

export interface UseAdminDataTableInput<TData extends RowData> {
	data: TData[];
	columns: AdminColumnDef<TData>[];
	getRowId: (row: TData) => string;
	sorting?: SortingState;
	columnSizing?: ColumnSizingState;
	onColumnSizingChange?: OnChangeFn<ColumnSizingState>;
}

/**
 * `@tanstack/react-table` v9 기반 어드민 공용 표 훅.
 * 서버 정렬(`manualSorting`)과 TanStack 내장 열 리사이즈(`columnResizeMode: "onChange"`)를 표준화한다.
 */
export function useAdminDataTable<TData extends RowData>({
	data,
	columns,
	getRowId,
	sorting,
	columnSizing,
	onColumnSizingChange,
}: UseAdminDataTableInput<TData>) {
	return useTable<AdminTableFeatures, TData>({
		features: adminTableFeatures,
		data,
		columns,
		getRowId,
		manualSorting: true,
		enableColumnResizing: true,
		columnResizeMode: "onChange",
		state: {
			sorting: sorting ?? [],
			columnSizing: columnSizing ?? {},
		},
		onColumnSizingChange,
	});
}

/**
 * 열 리사이즈 시 드래그한 열과 바로 오른쪽 인접 열의 너비 합을 일정하게 유지한다.
 * 전체 합이 변하지 않으므로 왼쪽·나머지 열의 경계는 한 픽셀도 움직이지 않는다.
 */
export function resizeAdjacentColumnSizing(
	prev: Readonly<Record<string, number>>,
	next: Readonly<Record<string, number>>,
	columnIds: readonly string[],
	defaults: Readonly<Record<string, number>>,
	minPx: number,
	maxPx: number,
): Record<string, number> {
	if (Object.keys(next).length === 0) return {};
	const base: Record<string, number> = { ...prev };
	for (const id of columnIds) {
		base[id] = Math.round(prev[id] ?? defaults[id] ?? minPx);
	}
	const changedId = columnIds.find((id) => next[id] !== undefined && Math.round(next[id]) !== base[id]);
	if (!changedId) return base;

	const idx = columnIds.indexOf(changedId);
	const rightId = columnIds[idx + 1];
	const desired = Math.round(next[changedId] ?? base[changedId] ?? minPx);
	if (!rightId) {
		base[changedId] = Math.max(minPx, Math.min(maxPx, desired));
		return base;
	}
	const curLeft = base[changedId] ?? minPx;
	const curRight = base[rightId] ?? minPx;
	const pairSum = curLeft + curRight;
	const lower = Math.max(minPx, pairSum - maxPx);
	const upper = Math.min(maxPx, pairSum - minPx);
	const newLeft = Math.max(lower, Math.min(upper, desired));
	base[changedId] = newLeft;
	base[rightId] = pairSum - newLeft;
	return base;
}

/** TanStack Table의 열 픽셀 크기를 100% 고정 표 비율(`widthPercent`) 맵으로 정규화한다. */
export function headersToWidthPercents<TData extends RowData>(
	headers: readonly Header<AdminTableFeatures, TData, unknown>[],
): Record<string, number> {
	const total = headers.reduce((sum, header) => sum + header.getSize(), 0) || 1;
	const percents: Record<string, number> = {};
	for (const header of headers) {
		percents[header.column.id] = Math.round((header.getSize() / total) * 1000) / 10;
	}
	return percents;
}
