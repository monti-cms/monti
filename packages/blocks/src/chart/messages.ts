import type { ChartDslErrorCode, ChartDslParseError } from "./types";

const MESSAGES: Readonly<Record<ChartDslErrorCode, string>> = {
	y_range_format: "y-range는 `y-range <최소> <최대>`로 적어 주세요",
	y_range_number: "y-range에는 숫자만 쓸 수 있어요",
	y_range_order: "y-range의 최소가 최대보다 작아야 해요",
	first_line: "첫 줄은 `chart <종류>`여야 해요",
	unsupported_type: "모르는 차트 종류예요: {type}",
	series_format: "series는 `series <열> | <이름> | <색>`으로 적어 주세요",
	series_color: "색은 chart-1부터 chart-5까지 쓸 수 있어요",
	series_duplicate: "같은 series가 이미 있어요: {key}",
	unknown_header: "모르는 줄이에요: {header}",
	data_required: "data 줄이 없어요",
	data_header_required: "data 바로 아래에 열 이름이 없어요",
	pie_option: "원 차트에는 쓸 수 없어요: {option}",
	pie_label_required: "원 차트에는 label 줄이 있어야 해요",
	pie_value_required: "원 차트에는 value 줄이 있어야 해요",
	pie_header_fields: "label이나 value로 적은 열이 data에 없어요",
	number_empty: "숫자가 비어 있어요: {field}",
	number_invalid: "숫자가 아니에요: {field}",
	x_required: "x 줄이 없어요",
	series_required: "series 줄이 없어요",
	series_header_keys: "x나 series로 적은 열이 data에 없어요",
};

/** 오류 하나를 알리는 문장. 줄 번호는 넣지 않는다. */
export function chartMessageOf({ code, values = {} }: ChartDslParseError, template?: string): string {
	return (template ?? MESSAGES[code]).replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
}

export const chartErrorMessage = (error: ChartDslParseError): string => chartMessageOf(error);
