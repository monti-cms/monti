import type {
	CartesianChartSpec,
	ChartDslParseError,
	ChartDslParseResult,
	ChartRow,
	NormalizeChartResult,
	PieChartSpec,
} from "./types";
import { CHART_THEME_TOKENS, chartColor } from "./values";

/** 원 차트에 쓸 수 없는 설정과, 그것이 적힌 줄을 담은 자리. */
const CARTESIAN_ONLY = [
	["show-values", "showValuesLine"],
	["hide-grid", "hideGridLine"],
	["hide-y-axis", "hideYAxisLine"],
	["y-range", "yRangeLine"],
] as const;

/** 표에서 `index`번째 행의 `key` 열에 적힌 글. 행이 짧으면 빈 글이다. */
const cellAt = ({ rows, tableHeaders }: ChartDslParseResult, index: number, key: string): string =>
	rows[index]?.[tableHeaders.lastIndexOf(key)] ?? "";

/** 숫자 칸의 값. 숫자가 아니면 `errors`에 더한다. */
function numberAt(parsed: ChartDslParseResult, index: number, field: string, errors: ChartDslParseError[]): number {
	const cell = cellAt(parsed, index, field);
	const value = Number(cell);
	const code = cell === "" ? "number_empty" : Number.isFinite(value) ? null : "number_invalid";
	if (code) errors.push({ line: parsed.rowLines[index] ?? 0, code, values: { field } });
	return value;
}

/** `Object.fromEntries`는 `__proto__` 같은 열 이름도 자체 속성으로 만든다. */
const rowOf = (entries: readonly (readonly [string, string | number])[]): ChartRow => Object.fromEntries(entries);

/** `data`의 머리 행이 적힌 줄. */
const headerLine = ({ dataLine = 0 }: ChartDslParseResult): number => dataLine + 1;

const hasColumns = ({ tableHeaders }: ChartDslParseResult, keys: readonly string[]): boolean =>
	keys.every((key) => tableHeaders.includes(key));

function normalizePie(parsed: ChartDslParseResult): NormalizeChartResult {
	const { labelKey, valueKey, rows } = parsed;
	const errors = CARTESIAN_ONLY.flatMap(([option, at]): ChartDslParseError[] => {
		const line = parsed[at];
		return line === undefined ? [] : [{ line, code: "pie_option", values: { option } }];
	});
	if (!labelKey) errors.push({ line: 2, code: "pie_label_required" });
	if (!valueKey) errors.push({ line: 3, code: "pie_value_required" });
	if (!labelKey || !valueKey) return { errors };
	if (!hasColumns(parsed, [labelKey, valueKey])) {
		return { errors: [...errors, { line: headerLine(parsed), code: "pie_header_fields" }] };
	}
	const data = rows.map((_, index) =>
		rowOf([
			[labelKey, cellAt(parsed, index, labelKey)],
			[valueKey, numberAt(parsed, index, valueKey, errors)],
			["fill", chartColor(CHART_THEME_TOKENS[index % CHART_THEME_TOKENS.length] ?? "chart-1")],
		]),
	);
	const options = { showTooltip: true, showLegend: data.length > 1 };
	const spec: PieChartSpec = { type: "pie", labelKey, valueKey, data, series: [], options };
	return errors.length > 0 ? { errors } : { errors, spec };
}

function normalizeCartesian(parsed: ChartDslParseResult, type: CartesianChartSpec["type"]): NormalizeChartResult {
	const { xKey, series, rows, showValues, hideGrid, hideYAxis, yRange } = parsed;
	const errors: ChartDslParseError[] = [];
	if (!xKey) errors.push({ line: 2, code: "x_required" });
	if (series.length === 0) errors.push({ line: 3, code: "series_required" });
	if (!xKey || series.length === 0) return { errors };
	if (!hasColumns(parsed, [xKey, ...series.map(({ key }) => key)])) {
		return { errors: [{ line: headerLine(parsed), code: "series_header_keys" }] };
	}
	const data = rows.map((_, index) =>
		rowOf([
			[xKey, cellAt(parsed, index, xKey)],
			...series.map(({ key }) => [key, numberAt(parsed, index, key, errors)] as const),
		]),
	);
	const options = { showTooltip: true, showLegend: series.length > 1, showValues, hideGrid, hideYAxis, yRange };
	return errors.length > 0 ? { errors } : { errors, spec: { type, xKey, data, series, options } };
}

/** 읽은 차트 글을 검사해 그릴 수 있는 모양으로 바꾼다. */
export function normalizeChartDsl(parsed: ChartDslParseResult): NormalizeChartResult {
	const { type, errors } = parsed;
	if (errors.length > 0 || !type) return { errors: [...errors] };
	return type === "pie" ? normalizePie(parsed) : normalizeCartesian(parsed, type);
}
