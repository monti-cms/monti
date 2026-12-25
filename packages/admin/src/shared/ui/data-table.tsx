import { Button, Chip, Icon, Popover, PopoverItem } from "@monti-cms/ui";
import { ArrowDown, ArrowUp, Check, ChevronDown } from "lucide-react";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import {
	columnPercents,
	pairStart,
	type ResizableColumnSpec,
	resizePair,
	sanitizeColumnSizing,
} from "../lib/column-widths.ts";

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

/** 표 열 헤더의 단일 정렬 토글 버튼(미디어 · 휴지통 공용). */
export function SortColumnButton({
	label,
	active,
	order,
	onClick,
}: {
	label: string;
	active: boolean;
	order: "asc" | "desc";
	onClick: () => void;
}) {
	return (
		<Button variant="quiet" size="xs" onClick={onClick}>
			<span className={active ? "font-semibold text-ink" : undefined}>{label}</span>
			{active ? <Icon icon={order === "asc" ? ArrowUp : ArrowDown} size="sm" /> : null}
		</Button>
	);
}

/** 표 열 헤더의 단일 선택 필터 팝오버(미디어 · 휴지통 `종류` 열 공용). */
export function SelectColumnFilter<T extends string>({
	label,
	ariaLabel,
	value,
	active,
	options,
	onSelect,
}: {
	label: string;
	ariaLabel: string;
	value: T;
	active: boolean;
	options: readonly { value: T; label: string }[];
	onSelect: (value: T) => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Popover
			open={open}
			onOpenChange={setOpen}
			align="start"
			trigger={
				<Button variant="quiet" size="xs" aria-label={ariaLabel}>
					<span className={active ? "font-semibold text-primary" : undefined}>{label}</span>
					<Icon icon={ChevronDown} size="sm" />
				</Button>
			}
		>
			<div className="flex min-w-36 flex-col gap-0.5">
				{options.map((option) => (
					<PopoverItem
						key={option.value}
						selected={value === option.value}
						onClick={() => {
							onSelect(option.value);
							setOpen(false);
						}}
					>
						<span className="flex-1">{option.label}</span>
						<span className="inline-flex w-4 shrink-0 justify-end">
							{value === option.value ? <Icon icon={Check} size="sm" /> : null}
						</span>
					</PopoverItem>
				))}
			</div>
		</Popover>
	);
}

/** 고정 표 너비에서 고정 소형 열 폭(`fixedColsPx`)을 뺀 가용 폭을 추적한다. */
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
	const tableRef = useRef<HTMLTableElement>(null);
	const startRef = useRef<Readonly<Record<string, number>> | null>(null);
	const draftRef = useRef<Readonly<Record<string, number>> | null>(null);
	const [draft, setDraft] = useState<Readonly<Record<string, number>> | null>(null);
	const saved = useMemo(() => sanitizeColumnSizing(savedWidths), [savedWidths]);
	const availablePx = useTableAvailableWidth(tableRef, fixedColsPx);
	const weights = useMemo(() => {
		const base: Record<string, number> = { ...saved };
		for (const col of columns) base[col.id] = saved[col.id] ?? col.defaultSize;
		return base;
	}, [columns, saved]);
	const widthPercents = columnPercents(columns, draft ?? weights, availablePx);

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
		const before = columnPercents(columns, start, availablePx);
		const after = columnPercents(columns, next, availablePx);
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
			onResize: (deltaPx: number) => {
				const start = pairStart(columns, startRef.current ?? weights, availablePx ?? 0, index);
				if (start) showDraft(resizePair(start, col.id, right.id, deltaPx));
			},
			onResizeEnd: () => endResize(col.id, right.id),
			onResetWidth: onReset,
		};
	};

	return { tableRef, getHeadProps };
}
