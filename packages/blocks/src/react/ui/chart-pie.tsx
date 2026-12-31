"use client";

import type { PieChartSpec } from "../../chart/types";
import { CHART_THEME_TOKENS, chartColor } from "../../chart/values";
import { type ChartName, type ChartSpot, ChartSpots } from "./chart-parts";
import { formatNumber, numberIn, point, textIn } from "./chart-scale";

const SIZE = 240;
const CENTER = SIZE / 2;
const RADIUS = CENTER - 4;

interface Slice extends ChartName {
	value: number;
	/** 시작하고 끝나는 자리. 한 바퀴가 `1`이다. */
	from: number;
	to: number;
}

/** 원 위의 자리. 열두 시에서 시계 방향으로 센다. */
const around = (turn: number, radius: number) =>
	[CENTER + radius * Math.sin(turn * 2 * Math.PI), CENTER - radius * Math.cos(turn * 2 * Math.PI)] as const;

/** 행마다의 조각. 음수는 `0`으로 센다. 적힌 값의 합이 `0` 이하면 비어 있다. */
export function slicesOf({ data, labelKey, valueKey }: PieChartSpec): Slice[] {
	const written = data.map((row) => numberIn(row, valueKey));
	// 가장 큰 값에 맞춘 2의 거듭제곱으로 나누면 합이 넘치지 않고 자릿수도 잃지 않는다. `2 ** 1024`는 `Infinity`다.
	const top = 2 ** Math.min(1023, Math.floor(Math.log2(Math.max(...written.map(Math.abs)))));
	// 소수는 적힌 값부터 반올림돼 `0.1 + 0.2 - 0.3`이 `0`이 아니다. 그만한 오차는 `0`으로 센다.
	const slack = written.every(Number.isInteger) ? 0 : written.length * Number.EPSILON;
	// 값이 모두 `0`이면 합이 `NaN`이라 `<=`로는 거르지 못한다.
	if (!(written.reduce((sum, value) => sum + value / top, 0) > slack)) return [];
	const values = written.map((value) => Math.max(0, value) / top);
	const total = values.reduce((sum, value) => sum + value, 0);
	let from = 0;
	return data.map((row, index) => {
		const start = from;
		from += (values[index] ?? 0) / total;
		return {
			key: String(index),
			name: textIn(row, labelKey),
			color: chartColor(CHART_THEME_TOKENS[index % CHART_THEME_TOKENS.length] ?? "chart-1"),
			value: numberIn(row, valueKey),
			from: start,
			to: from,
		};
	});
}

/** 조각의 둘레 위 점들. */
function edge({ from, to }: Slice, radius: number) {
	const steps = Math.max(2, Math.ceil((to - from) * 96));
	return Array.from({ length: steps + 1 }, (_, index) => around(from + ((to - from) * index) / steps, radius));
}

/** 조각 사이의 틈은 2px이다. 아주 얇은 조각은 틈을 줄여 남긴다. */
function slicePath(slice: Slice): string {
	const size = slice.to - slice.from;
	if (size > 0.9999) {
		const half = `A${RADIUS} ${RADIUS} 0 0 1 `;
		return `M${point(...around(0, RADIUS))}${half}${point(...around(0.5, RADIUS))}${half}${point(...around(0, RADIUS))}Z`;
	}
	const gap = Math.min(1 / (2 * Math.PI * RADIUS), size / 4);
	const [start, end] = [around(slice.from + gap, RADIUS), around(slice.to - gap, RADIUS)];
	const large = size > 0.5 ? 1 : 0;
	return `M${point(CENTER, CENTER)}L${point(...start)}A${RADIUS} ${RADIUS} 0 ${large} 1 ${point(...end)}Z`;
}

function spotOf(slice: Slice): ChartSpot {
	const percent = (value: number) => (value / SIZE) * 100;
	const [x, y] = around((slice.from + slice.to) / 2, RADIUS * 0.6);
	const points = [[CENTER, CENTER] as const, ...edge(slice, RADIUS)];
	return {
		key: slice.key,
		title: "",
		items: [{ ...slice, value: formatNumber(slice.value) }],
		x: percent(x),
		y: percent(y),
		shape: `polygon(${points.map(([left, top]) => `${percent(left)}% ${percent(top)}%`).join(", ")})`,
	};
}

/** 원 차트. */
export function PiePlot({ spec, slices }: { spec: PieChartSpec; slices: readonly Slice[] }) {
	const drawn = slices.filter(({ from, to }) => to > from);
	return (
		<ChartSpots spots={spec.options.showTooltip ? drawn.map(spotOf) : []}>
			{(active) => (
				<svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
					{drawn.map((slice, index) => (
						<path
							key={slice.key}
							className="monti-block-chart-slice"
							data-dim={(active !== null && active !== index) || undefined}
							fill={slice.color}
							d={slicePath(slice)}
						/>
					))}
				</svg>
			)}
		</ChartSpots>
	);
}
