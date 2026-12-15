import { Button, Chip } from "@monti-cms/ui";
import {
	type ColumnDef,
	type ColumnSizingState,
	columnResizingFeature,
	columnSizingFeature,
	type OnChangeFn,
	type RowData,
	rowSortingFeature,
	type SortingState,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";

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
					<span className="text-ink-soft">{chip.label}</span>
					<span className="px-1 text-ink-soft">·</span>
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
	leftMinPx: number,
	rightMinPx = leftMinPx,
): Record<string, number> {
	const curLeft = base[leftId] ?? leftMinPx;
	const curRight = base[rightId] ?? rightMinPx;
	const pairSum = curLeft + curRight;
	// 좁은 화면에서 이미 최소 폭보다 작게 그려진 열은 현재 너비를 하한으로 유지해 첫 드래그 점프를 막는다.
	const leftFloor = Math.min(leftMinPx, curLeft);
	const rightFloor = Math.min(rightMinPx, curRight);
	const maxLeft = Math.max(leftFloor, pairSum - rightFloor);
	const newLeft = Math.max(leftFloor, Math.min(maxLeft, curLeft + deltaPx));
	const newRight = pairSum - newLeft;
	return {
		...base,
		[leftId]: Math.round(newLeft * 10) / 10,
		[rightId]: Math.round(newRight * 10) / 10,
	};
}

export interface ColumnWidthSpec {
	id: string;
	size: number;
	/** 자동 분배 시 보장할 최소 화면 픽셀 너비(좁은 창에서 상태·날짜가 잘리지 않게). */
	minPx?: number;
}

/**
 * 열 가중치(`size`)와 최소 화면 너비(`minPx`)를 실제 가용 표 폭(`availablePx`)에 맞춰 100% 비율 맵으로 계산한다.
 * 좁은 창에서 `minPx` 미만으로 줄어드는 열을 먼저 바닥값으로 고정하고, 남는 폭을 나머지 열에 비율대로 나눈다.
 */
export function computeColumnWidthPercents(
	items: readonly ColumnWidthSpec[],
	availablePx?: number,
): Record<string, number> {
	const totalSize = items.reduce((sum, item) => sum + item.size, 0) || 1;
	if (availablePx === undefined || availablePx <= 0) {
		const fallback: Record<string, number> = {};
		for (const item of items) {
			fallback[item.id] = Math.round((item.size / totalSize) * 10000) / 100;
		}
		return fallback;
	}

	const floors = items.map((item) => Math.max(0, item.minPx ?? 0));
	const totalFloor = floors.reduce((sum, floor) => sum + floor, 0);
	const widths = items.map((item) => (item.size / totalSize) * availablePx);

	if (totalFloor > availablePx) {
		for (let i = 0; i < items.length; i++) {
			widths[i] = ((floors[i] ?? 0) / totalFloor) * availablePx;
		}
	} else if (totalFloor > 0) {
		const locked = new Array<boolean>(items.length).fill(false);
		for (let pass = 0; pass < items.length; pass++) {
			let changed = false;
			for (let i = 0; i < items.length; i++) {
				if (!locked[i] && (widths[i] ?? 0) < (floors[i] ?? 0)) {
					widths[i] = floors[i] ?? 0;
					locked[i] = true;
					changed = true;
				}
			}
			if (!changed) break;
			let lockedSum = 0;
			let freeSize = 0;
			for (let i = 0; i < items.length; i++) {
				if (locked[i]) lockedSum += widths[i] ?? 0;
				else freeSize += items[i]?.size ?? 0;
			}
			const remaining = Math.max(0, availablePx - lockedSum);
			if (freeSize <= 0) break;
			for (let i = 0; i < items.length; i++) {
				if (!locked[i]) widths[i] = ((items[i]?.size ?? 0) / freeSize) * remaining;
			}
		}
	}

	const percents: Record<string, number> = {};
	for (let i = 0; i < items.length; i++) {
		const item = items[i];
		if (!item) continue;
		percents[item.id] = Math.round(((widths[i] ?? 0) / availablePx) * 10000) / 100;
	}
	return percents;
}

/** 고정 표 래퍼 너비에서 고정 소형 열 폭(`fixedColsPx`)을 뺀 가용 폭을 추적한다. */
function useTableAvailableWidth(ref: RefObject<HTMLElement | null>, fixedColsPx = 80): number | undefined {
	const [availablePx, setAvailablePx] = useState<number | undefined>(undefined);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const measure = () => {
			const next = Math.max(0, Math.round(el.getBoundingClientRect().width - fixedColsPx));
			setAvailablePx((prev) => (prev === next ? prev : next));
		};
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, [ref, fixedColsPx]);
	return availablePx;
}

export const MIN_COL_PX = 80;
export const MIN_SAVED_COL_PX = 20;
export const MAX_COL_PX = 4000;

/** 저장된 열 너비 맵에서 유효한 범위(`MIN_SAVED_COL_PX..MAX_COL_PX`)의 숫자만 추린다. */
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

/** 표 머리(`thead th[data-slot='table-head']`)에서 앞·뒤 소형 열을 제외한 가변 열의 현재 렌더 픽셀 폭을 측정한다. */
function snapshotRenderedColumnWidths(
	container: HTMLElement | null,
	visibleIds: readonly string[],
	columnSizing: Readonly<Record<string, number>>,
	defaultSizes: Readonly<Record<string, number>>,
): Record<string, number> {
	const domHeads = container?.querySelectorAll("thead th[data-slot='table-head']") ?? [];
	const snapshot: Record<string, number> = { ...columnSizing };
	for (let i = 0; i < visibleIds.length; i++) {
		const id = visibleIds[i];
		if (!id) continue;
		const measured = domHeads[i + 1]?.getBoundingClientRect().width;
		snapshot[id] =
			measured && measured > 0 ? Math.round(measured * 10) / 10 : (columnSizing[id] ?? defaultSizes[id] ?? MIN_COL_PX);
	}
	return snapshot;
}

export interface ResizableColumnSpec {
	id: string;
	defaultSize: number;
	minPx?: number;
}

/** 표 공통 열 너비 분배 · 인접 열 드래그 리사이즈 · 더블클릭 초기화 훅(글 목록 · 미디어 · 휴지통 공용). */
export function useResizableColumns({
	columns,
	savedWidths,
	onResize,
	onReset,
	fixedColsPx = 80,
}: {
	columns: readonly ResizableColumnSpec[];
	savedWidths?: Readonly<Record<string, number>>;
	onResize: (widths: Record<string, number>) => void;
	onReset: () => void;
	fixedColsPx?: number;
}) {
	const tableWrapRef = useRef<HTMLDivElement>(null);
	const resizeBaseRef = useRef<Record<string, number> | null>(null);
	const columnSizing = useMemo(() => sanitizeColumnSizing(savedWidths), [savedWidths]);
	const availablePx = useTableAvailableWidth(tableWrapRef, fixedColsPx);
	const visibleIds = useMemo(() => columns.map((col) => col.id), [columns]);
	const defaultSizes = useMemo(() => Object.fromEntries(columns.map((col) => [col.id, col.defaultSize])), [columns]);
	const widthPercents = computeColumnWidthPercents(
		columns.map((col) => ({
			id: col.id,
			size: columnSizing[col.id] ?? col.defaultSize,
			minPx: col.minPx ?? MIN_COL_PX,
		})),
		availablePx,
	);

	const getHeadProps = (index: number, resizeLabel: string) => {
		const col = columns[index];
		const right = columns[index + 1];
		const canResize = Boolean(col && right);
		return {
			widthPercent: col ? widthPercents[col.id] : undefined,
			resizeLabel: canResize ? resizeLabel : undefined,
			onResizeStart: canResize
				? () => {
						resizeBaseRef.current = snapshotRenderedColumnWidths(
							tableWrapRef.current,
							visibleIds,
							columnSizing,
							defaultSizes,
						);
					}
				: undefined,
			onResize:
				canResize && col && right
					? (deltaPx: number) => {
							const base =
								resizeBaseRef.current ??
								snapshotRenderedColumnWidths(tableWrapRef.current, visibleIds, columnSizing, defaultSizes);
							onResize(
								computeAdjacentColumnWidths(
									base,
									col.id,
									right.id,
									deltaPx,
									col.minPx ?? MIN_COL_PX,
									right.minPx ?? MIN_COL_PX,
								),
							);
						}
					: undefined,
			onResetWidth: canResize ? onReset : undefined,
		};
	};

	return { tableWrapRef, columnSizing, getHeadProps };
}
