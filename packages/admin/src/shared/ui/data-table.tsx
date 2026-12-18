import { Button, Chip } from "@monti-cms/ui";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { resizePair } from "../lib/column-widths.ts";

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
// 설정 저장 범위(prefs 스키마의 5~10000)와 같다.
const MIN_SAVED_WEIGHT = 5;
const MAX_SAVED_WEIGHT = 10000;

/** 저장된 열 비중 맵에서 유효한 범위(`MIN_SAVED_WEIGHT..MAX_SAVED_WEIGHT`)의 숫자만 추린다. */
function sanitizeColumnSizing(saved?: Readonly<Record<string, number>>): Record<string, number> {
	const result: Record<string, number> = {};
	if (!saved) return result;
	for (const [key, val] of Object.entries(saved)) {
		if (typeof val === "number" && Number.isFinite(val) && val >= MIN_SAVED_WEIGHT && val <= MAX_SAVED_WEIGHT) {
			result[key] = Math.round(val * 10) / 10;
		}
	}
	return result;
}

export interface ResizableColumnSpec {
	id: string;
	defaultSize: number;
	minPx?: number;
}

function widthPercentsFor(
	columns: readonly ResizableColumnSpec[],
	weights: Readonly<Record<string, number>>,
	availablePx: number | undefined,
): Record<string, number> {
	return computeColumnWidthPercents(
		columns.map((col) => ({ id: col.id, size: weights[col.id] ?? col.defaultSize, minPx: col.minPx ?? MIN_COL_PX })),
		availablePx,
	);
}

/**
 * 표 공통 열 너비 분배 · 인접 열 드래그 리사이즈 · 더블클릭 초기화 훅(글 목록 · 미디어 공용).
 * 끄는 동안에는 화면 안의 비중만 바꾸고, 손을 뗄 때 두 열의 그려진 폭이 달라졌으면 한 번 저장한다.
 */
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
	const startRef = useRef<Readonly<Record<string, number>> | null>(null);
	const draftRef = useRef<Readonly<Record<string, number>> | null>(null);
	const [draft, setDraft] = useState<Readonly<Record<string, number>> | null>(null);
	const saved = useMemo(() => sanitizeColumnSizing(savedWidths), [savedWidths]);
	const availablePx = useTableAvailableWidth(tableWrapRef, fixedColsPx);
	const weights = useMemo(() => {
		const base: Record<string, number> = { ...saved };
		for (const col of columns) base[col.id] = saved[col.id] ?? col.defaultSize;
		return base;
	}, [columns, saved]);
	const widthPercents = widthPercentsFor(columns, draft ?? weights, availablePx);

	const showDraft = (next: Readonly<Record<string, number>> | null) => {
		draftRef.current = next;
		setDraft(next);
	};

	const endResize = (left: string, right: string) => {
		const start = startRef.current;
		const next = draftRef.current;
		startRef.current = null;
		showDraft(null);
		if (!start || !next) return;
		const before = widthPercentsFor(columns, start, availablePx);
		const after = widthPercentsFor(columns, next, availablePx);
		if (before[left] !== after[left] || before[right] !== after[right]) onResize({ ...next });
	};

	const getHeadProps = (index: number, resizeLabel: string) => {
		const col = columns[index];
		const right = columns[index + 1];
		if (!col || !right) return { widthPercent: col ? widthPercents[col.id] : undefined };
		return {
			widthPercent: widthPercents[col.id],
			resizeLabel,
			onResizeStart: () => {
				startRef.current = draftRef.current ?? weights;
			},
			onResize: (deltaPx: number, leftPx: number, rightPx: number) => {
				const start = startRef.current ?? weights;
				const leftMin = col.minPx ?? MIN_COL_PX;
				const rightMin = right.minPx ?? MIN_COL_PX;
				showDraft(resizePair({ weights: start, leftPx, rightPx, leftMin, rightMin }, col.id, right.id, deltaPx));
			},
			onResizeEnd: () => endResize(col.id, right.id),
			onResetWidth: onReset,
		};
	};

	return { tableWrapRef, getHeadProps };
}
