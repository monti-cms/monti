// 표 열 너비의 저장 값은 창 폭과 상관없는 비중(weight)이다. 끌기는 이웃한 두 열의 비중만 바꾼다.

/** 한 열의 비중이 움직이는 범위. 설정 저장 범위(prefs 스키마의 5~10000)와 같다. */
const MIN_WEIGHT = 5;
const MAX_WEIGHT = 10000;

/** 따로 정하지 않은 열의 최소 폭(px). */
export const MIN_COL_PX = 80;

/** 연도까지 포함한 짧은 날짜(13px)와 셀의 좌우 여백을 수용하는 폭. */
export const DATE_COLUMN_FLOORS = { minPx: 104, fitPx: 100 } as const;

export interface ColumnWidthSpec {
	id: string;
	size: number;
	/** 자동 분배 시 보장할 최소 화면 픽셀 너비(좁은 창에서 상태·날짜가 잘리지 않게). */
	minPx?: number;
	/** `minPx`의 합도 안 들어가는 표에서 지킬 폭. 값이 `…`로 잘리지 않는 가장 좁은 폭이다. */
	fitPx?: number;
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** `px`를 `weights`의 비율대로 나누되, `floors`보다 좁아지는 열은 그 폭에 고정하고 남는 폭만 나머지 열에 나눈다. */
function shareWidths(weights: readonly number[], floors: readonly number[], px: number): number[] {
	const locked = new Set<number>();
	for (;;) {
		const free = weights.map((weight, i) => (locked.has(i) ? 0 : weight));
		const rest = Math.max(0, px - sum(floors.filter((_, i) => locked.has(i))));
		const widths = floors.map((floor, i) => (locked.has(i) ? floor : ((free[i] ?? 0) / (sum(free) || 1)) * rest));
		const short = widths.flatMap((width, i) => (!locked.has(i) && width < (floors[i] ?? 0) ? [i] : []));
		if (short.length === 0) return widths;
		for (const i of short) locked.add(i);
	}
}

/**
 * 열 가중치(`size`)를 가용 표 폭(`availablePx`)에 나눈 폭(px). `minPx`보다 좁아지는 열은 그 폭을 지킨다.
 * 최소 폭의 합도 안 들어가는 표에서는 최소 폭의 비율대로 줄이되, 짧은 값이 든 열은 `fitPx`를 지키고 긴 글이 든 열이 더 줄어든다.
 */
function columnWidthsPx(items: readonly ColumnWidthSpec[], availablePx: number): number[] {
	const floors = items.map((item) => Math.max(0, item.minPx ?? 0));
	if (sum(floors) <= availablePx) {
		return shareWidths(
			items.map((item) => item.size),
			floors,
			availablePx,
		);
	}
	const fits = items.map((item) => Math.max(0, item.fitPx ?? 0));
	return shareWidths(floors, sum(fits) <= availablePx ? fits : fits.map(() => 0), availablePx);
}

/** 열 가중치와 최소 화면 너비를 실제 가용 표 폭에 맞춰 100% 비율 맵으로 계산한다. */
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

	const widths = columnWidthsPx(items, availablePx);
	const percents: Record<string, number> = {};
	for (let i = 0; i < items.length; i++) {
		const item = items[i];
		if (!item) continue;
		percents[item.id] = Math.round(((widths[i] ?? 0) / availablePx) * 10000) / 100;
	}
	return percents;
}

/** 저장된 열 비중 맵에서 유효한 범위(`MIN_WEIGHT..MAX_WEIGHT`)의 숫자만 추린다. */
export function sanitizeColumnSizing(saved?: Readonly<Record<string, number>>): Record<string, number> {
	const result: Record<string, number> = {};
	if (!saved) return result;
	for (const [key, val] of Object.entries(saved)) {
		if (typeof val === "number" && Number.isFinite(val) && val >= MIN_WEIGHT && val <= MAX_WEIGHT) {
			result[key] = Math.round(val * 10) / 10;
		}
	}
	return result;
}

export interface ResizableColumnSpec {
	id: string;
	defaultSize: number;
	minPx?: number;
	fitPx?: number;
}

const widthSpecs = (columns: readonly ResizableColumnSpec[], weights: Readonly<Record<string, number>>) =>
	columns.map((col) => ({
		id: col.id,
		size: weights[col.id] ?? col.defaultSize,
		minPx: col.minPx ?? MIN_COL_PX,
		fitPx: col.fitPx,
	}));

/** 열마다 정한 비중(없으면 기본값)으로 나눈 폭(%). */
export function columnPercents(
	columns: readonly ResizableColumnSpec[],
	weights: Readonly<Record<string, number>>,
	availablePx: number | undefined,
): Record<string, number> {
	return computeColumnWidthPercents(widthSpecs(columns, weights), availablePx);
}

/** 끌기를 시작할 때의 두 열 상태. */
export interface PairStart {
	/** 끌기 시작 때의 비중(포인터는 누를 때 한 번, 키보드는 키마다). */
	weights: Readonly<Record<string, number>>;
	/** 끌기 시작 때 그려진 왼쪽·오른쪽 열의 폭(px). */
	leftPx: number;
	rightPx: number;
	/** 열마다 다른 최소 폭(px). */
	leftMin: number;
	rightMin: number;
	/** 비중 1이 차지할 수 있는 가장 큰 폭(px). 이보다 크면 두 열 밖의 열이 움직인다. */
	maxScale: number;
}

/** `columns[index]`와 그 오른쪽 열을 끌기 시작할 때의 상태. 오른쪽 열이 없으면 `null`. */
export function pairStart(
	columns: readonly ResizableColumnSpec[],
	weights: Readonly<Record<string, number>>,
	availablePx: number,
	index: number,
): PairStart | null {
	const specs = widthSpecs(columns, weights);
	const widths = columnWidthsPx(specs, availablePx);
	const drawn = specs.map((spec, i) => ({ ...spec, px: widths[i] ?? 0 }));
	const [left, right] = [drawn[index], drawn[index + 1]];
	if (!left || !right) return null;
	const outside = drawn.filter((col) => col !== left && col !== right).map((col) => col.px / col.size);
	return {
		weights,
		leftPx: left.px,
		rightPx: right.px,
		leftMin: left.minPx,
		rightMin: right.minPx,
		maxScale: Math.min(...outside),
	};
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * 경계선을 `deltaPx`만큼 끈 뒤의 비중. 두 열의 비중을 끈 뒤의 폭에서 다시 구하므로, 최소 폭에 걸려 있던 열도 바로 따라온다.
 * 두 비중의 합은 지키되, 그러면 두 열 밖의 열이 움직이는 좁은 표에서만 합을 늘린다.
 */
export function resizePair(
	start: PairStart,
	left: string,
	right: string,
	deltaPx: number,
): Readonly<Record<string, number>> {
	const pairPx = start.leftPx + start.rightPx;
	if (pairPx < start.leftMin + start.rightMin) return start.weights;
	const newLeftPx = clamp(start.leftPx + deltaPx, start.leftMin, pairPx - start.rightMin);
	if (newLeftPx === start.leftPx) return start.weights;
	const scale = Math.min(pairPx / ((start.weights[left] ?? 0) + (start.weights[right] ?? 0)), start.maxScale);
	const pairWeight = pairPx / scale;
	const nextLeft = clamp(newLeftPx / scale, MIN_WEIGHT, pairWeight - MIN_WEIGHT);
	return {
		...start.weights,
		[left]: Math.min(nextLeft, MAX_WEIGHT),
		[right]: Math.min(pairWeight - nextLeft, MAX_WEIGHT),
	};
}
