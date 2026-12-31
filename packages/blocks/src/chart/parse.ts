import type { ChartDslErrorCode, ChartDslParseError, ChartDslParseResult, ChartValueRange } from "./types";
import { CHART_THEME_TOKENS, CHART_TYPES } from "./values";

/** 이름 뒤에 값을 적는 줄과, 그 값을 담을 자리. */
const KEYS = { x: "xKey", label: "labelKey", value: "valueKey" } as const;

/** 적으면 켜지는 줄과, 그것을 담을 자리. */
const FLAGS = { "show-values": "showValues", "hide-grid": "hideGrid", "hide-y-axis": "hideYAxis" } as const;

const isOwnKey = <T extends object>(table: T, key: string): key is Extract<keyof T, string> =>
	Object.hasOwn(table, key);

const splitCells = (line: string): string[] => line.split("|").map((cell) => cell.trim());

/** `y-range` 뒤에 적힌 범위. 쓸 수 없으면 오류의 종류다. */
function rangeOf(written: string): ChartValueRange | ChartDslErrorCode {
	const words = written.split(/\s+/);
	if (words.length !== 2) return "y_range_format";
	const [min = Number.NaN, max = Number.NaN] = words.map(Number);
	if (!Number.isFinite(min) || !Number.isFinite(max)) return "y_range_number";
	return min < max ? { min, max } : "y_range_order";
}

function readRange(result: ChartDslParseResult, written: string, line: number): void {
	const range = rangeOf(written);
	if (typeof range === "string") {
		result.errors.push({ line, code: range });
		return;
	}
	result.yRange = range;
	result.yRangeLine = line;
}

/** `series <열> | <이름> | <색>`. */
function readSeries({ series, errors }: ChartDslParseResult, written: string, line: number): void {
	const [key, label, color] = splitCells(written);
	const colorToken = CHART_THEME_TOKENS.find((token) => token === color);
	if (!key || !label || !color) errors.push({ line, code: "series_format" });
	else if (!colorToken) errors.push({ line, code: "series_color" });
	else if (series.some((each) => each.key === key)) errors.push({ line, code: "series_duplicate", values: { key } });
	else series.push({ key, label, colorToken });
}

/** `data` 앞의 줄 하나. */
function readHeader(result: ChartDslParseResult, header: string, line: number): void {
	const space = header.indexOf(" ");
	const [word, written] = space < 0 ? [header, ""] : [header.slice(0, space), header.slice(space).trim()];
	if (written === "" && isOwnKey(FLAGS, word)) {
		result[FLAGS[word]] = true;
		result[`${FLAGS[word]}Line`] = line;
	} else if (written !== "" && isOwnKey(KEYS, word)) result[KEYS[word]] = written;
	else if (written !== "" && word === "y-range") readRange(result, written, line);
	else if (written !== "" && word === "series") readSeries(result, written, line);
	else result.errors.push({ line, code: "unknown_header", values: { header } });
}

/** `data` 줄(`dataLine`) 아래의 표. */
function readTable(result: ChartDslParseResult, lines: readonly string[], dataLine: number): void {
	result.dataLine = dataLine;
	const headers = lines[dataLine];
	if (!headers) {
		result.errors.push({ line: dataLine + 1, code: "data_header_required" });
		return;
	}
	result.tableHeaders = splitCells(headers);
	for (const [index, line] of lines.entries()) {
		if (index <= dataLine || line === "") continue;
		result.rows.push(splitCells(line));
		result.rowLines.push(index + 1);
	}
}

/** 첫 줄 `chart <종류>`의 종류. 쓸 수 없으면 오류다. */
function typeOf(first: string): Pick<ChartDslParseResult, "type"> | ChartDslParseError {
	const written = /^chart\s+(\S+)$/.exec(first)?.[1];
	if (written === undefined) return { line: 1, code: "first_line" };
	const type = CHART_TYPES.find((each) => each === written);
	return type ? { type } : { line: 1, code: "unsupported_type", values: { type: written } };
}

/** 차트 글을 읽는다. 오류가 있어도 던지지 않고 `errors`에 모은다. */
export function parseChartDsl(source: string): ChartDslParseResult {
	const lines = source.split("\n").map((line) => line.trim());
	const result: ChartDslParseResult = {
		source,
		showValues: false,
		hideGrid: false,
		hideYAxis: false,
		series: [],
		tableHeaders: [],
		rows: [],
		rowLines: [],
		errors: [],
	};
	const type = typeOf(lines[0] ?? "");
	if ("code" in type) return { ...result, errors: [type] };
	result.type = type.type;
	const dataIndex = lines.indexOf("data");
	const headers = lines.slice(0, dataIndex < 0 ? undefined : dataIndex);
	for (const [index, header] of headers.entries()) if (index > 0 && header) readHeader(result, header, index + 1);
	if (dataIndex < 0) result.errors.push({ line: lines.length, code: "data_required" });
	else readTable(result, lines, dataIndex + 1);
	return result;
}
