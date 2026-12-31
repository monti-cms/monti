import type { CartesianChartSpec, ChartRow, ChartValueRange } from "../../chart/types";

// 차트의 좌표 계산. 값이 아주 크거나 작아도 늘 유한한 좌표가 나온다.

/** 행의 값. 숫자로 셀 수 없으면 `0`이다. 열 이름은 사용자가 정하므로 자체 속성만 읽는다. */
export function numberIn(row: ChartRow | undefined, key: string): number {
	const value = row && Object.hasOwn(row, key) ? Number(row[key]) : 0;
	return Number.isFinite(value) ? value : 0;
}

/** 적힌 십진수를 `자릿수 × 10^지수`로 나눈 것. */
function decimalOf(value: number): readonly [bigint, number] {
	const [digits = "", power = "0"] = String(value).split("e");
	const [whole = "", fraction = ""] = digits.split(".");
	return [BigInt(whole + fraction), Number(power) - fraction.length];
}

/** 유한한 값들의 합이 `0`보다 큰지. 그냥 더하면 순서에 따라 오차가 남거나 넘쳐, 적힌 십진수 그대로 정확히 더한다. */
export function isSumPositive(values: readonly number[]): boolean {
	const decimals = values.map(decimalOf);
	const low = Math.min(...decimals.map(([, power]) => power));
	return decimals.reduce((sum, [digits, power]) => sum + digits * 10n ** BigInt(power - low), 0n) > 0n;
}

/** 행의 값을 보이는 글로. */
export const textIn = (row: ChartRow, key: string): string => (Object.hasOwn(row, key) ? String(row[key]) : "");

/** 서버와 브라우저가 같은 글을 그리도록 지역 설정을 고정한다. */
const NUMBER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });

export const formatNumber = (value: number): string => {
	const size = Math.abs(value);
	return size !== 0 && (size >= 1e15 || size < 1e-6) ? value.toExponential(2) : NUMBER.format(value);
};

/** 눈금마다의 글. 만 이상이 하나라도 있으면 모두 `12K`처럼 줄인다. */
function tickTexts(ticks: readonly number[]): string[] {
	const top = Math.max(...ticks.map(Math.abs));
	return ticks.map(top >= 1e4 && top < 1e15 ? (each) => COMPACT.format(each) : formatNumber);
}

/** 읽기 좋은 눈금 간격(1 · 2 · 2.5 · 5 · 10의 배수). 구할 수 없으면 `0`이다. */
function niceStep({ min, max }: ChartValueRange): number {
	const raw = max / 4 - min / 4;
	const power = 10 ** Math.floor(Math.log10(raw));
	const step = power * ([1, 2, 2.5, 5].find((each) => each * power >= raw) ?? 10);
	return Number.isFinite(step) && Number.isFinite(1 / step) ? step : 0;
}

export interface ValueScale extends ChartValueRange {
	ticks: { value: number; text: string }[];
	/** 값의 자리. 아래 끝이 `0`, 위 끝이 `1`이고 그 밖의 값은 끝에 붙는다. */
	at: (value: number) => number;
}

/** 값의 범위를 0과 1 사이로 옮기는 자. 범위를 정하지 않았으면 0을 담고 눈금에 맞춰 넓힌다. */
export function valueScale(values: readonly number[], fixed?: ChartValueRange): ValueScale {
	let min = fixed?.min ?? Math.min(0, ...values);
	let max = fixed?.max ?? Math.max(0, ...values);
	if (min === max) max = min + 1;
	const step = niceStep({ min, max });
	const [low, high] = [Math.floor(min / step) * step, Math.ceil(max / step) * step];
	const canGrow = !fixed && Number.isFinite(low) && Number.isFinite(high);
	if (canGrow) [min, max] = [low, high];
	const first = Math.ceil(min / step);
	const count = Math.floor(max / step) - first + 1;
	const ticks = Array.from({ length: step > 0 && count <= 10 ? count : 0 }, (_, index) =>
		Number(((first + index) * step).toPrecision(12)),
	);
	// 반씩 나눠 빼면 가장 큰 수끼리도 넘치지 않는다.
	const span = max / 2 - min / 2;
	const at = (value: number) => (span > 0 ? Math.min(1, Math.max(0, (value / 2 - min / 2) / span)) : 0);
	const marks = ticks.length > 1 ? ticks : [min, max];
	const texts = tickTexts(marks);
	return { min, max, ticks: marks.map((value, index) => ({ value, text: texts[index] ?? "" })), at };
}

/** 차트에 그릴 값 전부. */
export const valuesOf = ({ data, series }: CartesianChartSpec): number[] =>
	data.flatMap((row) => series.map(({ key }) => numberIn(row, key)));

/** 12px 글자의 어림 폭. 한글처럼 넓은 글자는 12, 나머지는 7.5로 센다. */
export const textWidth = (value: string): number =>
	[...value].reduce((width, each) => width + (each > "\u1100" ? 12 : 7.5), 0);

/** `width`를 넘는 글의 끝을 줄인다. */
export function fitText(value: string, width: number): string {
	if (textWidth(value) <= width) return value;
	let used = textWidth("…");
	const kept = [...value].filter((each) => {
		used += textWidth(each);
		return used <= width;
	});
	return `${kept.join("")}…`;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** SVG 경로의 점 하나. */
export const point = (x: number, y: number): string => `${round(x)} ${round(y)}`;
