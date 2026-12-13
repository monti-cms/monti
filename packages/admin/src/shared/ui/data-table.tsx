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
 * 열 경계 드래그 시 시작 시점의 실제 화면 픽셀 너비 스냅샷(`base`)에서
 * `leftId`와 바로 오른쪽 인접 열 `rightId`의 합을 유지한 채 1:1 픽셀로 너비를 나눈다.
 */
export function computeAdjacentColumnWidths(
	base: Readonly<Record<string, number>>,
	leftId: string,
	rightId: string,
	deltaPx: number,
	minPx: number,
): Record<string, number> {
	const curLeft = base[leftId] ?? minPx;
	const curRight = base[rightId] ?? minPx;
	const pairSum = curLeft + curRight;
	// 좁은 화면에서 이미 minPx보다 작게 그려진 열은 현재 너비를 하한으로 유지해 첫 드래그 점프를 막는다.
	const leftFloor = Math.min(minPx, curLeft);
	const rightFloor = Math.min(minPx, curRight);
	const maxLeft = Math.max(leftFloor, pairSum - rightFloor);
	const newLeft = Math.max(leftFloor, Math.min(maxLeft, curLeft + deltaPx));
	const newRight = pairSum - newLeft;
	return {
		...base,
		[leftId]: Math.round(newLeft * 10) / 10,
		[rightId]: Math.round(newRight * 10) / 10,
	};
}

/** TanStack Table의 열 픽셀 크기를 100% 고정 표 비율(`widthPercent`, 소수 둘째 자리) 맵으로 정규화한다. */
export function headersToWidthPercents<TData extends RowData>(
	headers: readonly Header<AdminTableFeatures, TData, unknown>[],
): Record<string, number> {
	const total = headers.reduce((sum, header) => sum + header.getSize(), 0) || 1;
	const percents: Record<string, number> = {};
	for (const header of headers) {
		percents[header.column.id] = Math.round((header.getSize() / total) * 10000) / 100;
	}
	return percents;
}
