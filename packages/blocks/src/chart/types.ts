import type { ChartThemeToken, ChartType } from "./values";

/** 차트 문법 오류의 종류. 문장은 `chartErrorMessage`가 만든다. */
export type ChartDslErrorCode =
	| "y_range_format"
	| "y_range_number"
	| "y_range_order"
	| "first_line"
	| "unsupported_type"
	| "series_format"
	| "series_color"
	| "series_duplicate"
	| "unknown_header"
	| "data_required"
	| "data_header_required"
	| "pie_option"
	| "pie_label_required"
	| "pie_value_required"
	| "pie_header_fields"
	| "number_empty"
	| "number_invalid"
	| "x_required"
	| "series_required"
	| "series_header_keys";

/** 차트 문법 오류 하나. */
export interface ChartDslParseError {
	/** 원본에서 센 줄 번호(1부터). */
	line: number;
	code: ChartDslErrorCode;
	/** 문장에 채울 값. */
	values?: Readonly<Record<string, string>>;
}

export interface ChartValueRange {
	min: number;
	max: number;
}

export interface NormalizedChartSeries {
	/** 값이 든 열의 이름. */
	key: string;
	label: string;
	colorToken: ChartThemeToken;
}

/** `parseChartDsl`이 읽은 그대로. `...Line`은 그것이 적힌 줄 번호다. */
export interface ChartDslParseResult {
	source: string;
	type?: ChartType;
	xKey?: string;
	labelKey?: string;
	valueKey?: string;
	showValues: boolean;
	showValuesLine?: number;
	hideGrid: boolean;
	hideGridLine?: number;
	hideYAxis: boolean;
	hideYAxisLine?: number;
	yRange?: ChartValueRange;
	yRangeLine?: number;
	series: NormalizedChartSeries[];
	tableHeaders: string[];
	rows: string[][];
	/** `rows`의 행마다 원본에서 센 줄 번호. 행 사이의 빈 줄도 센다. */
	rowLines: number[];
	dataLine?: number;
	errors: ChartDslParseError[];
}

/** 열 이름으로 찾는 값들. 열 이름은 사용자가 정하므로 늘 자체 속성이다. */
export type ChartRow = Record<string, string | number>;

/** 막대 · 꺾은선 · 영역 차트. */
export interface CartesianChartSpec {
	type: "bar" | "line" | "area";
	xKey: string;
	data: ChartRow[];
	series: NormalizedChartSeries[];
	options: {
		showTooltip: boolean;
		showLegend: boolean;
		showValues: boolean;
		hideGrid: boolean;
		hideYAxis: boolean;
		yRange?: ChartValueRange;
	};
}

/** 원 차트. 행마다 `fill`에 테마의 색(`var(--chart-1)`)을 담는다. */
export interface PieChartSpec {
	type: "pie";
	labelKey: string;
	valueKey: string;
	data: ChartRow[];
	series: [];
	options: {
		showTooltip: boolean;
		showLegend: boolean;
	};
}

export type NormalizedChartSpec = CartesianChartSpec | PieChartSpec;

/** 오류가 하나라도 있으면 `spec`이 없다. */
export interface NormalizeChartResult {
	spec?: NormalizedChartSpec;
	errors: ChartDslParseError[];
}
