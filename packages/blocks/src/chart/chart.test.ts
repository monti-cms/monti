import { describe, expect, it } from "vitest";
import { type ChartDslErrorCode, chartColor, chartErrorMessage, normalizeChartDsl, parseChartDsl } from "./index";

const read = (...lines: string[]) => normalizeChartDsl(parseChartDsl(lines.join("\n")));

const SERIES = ["series 새 글 | 새로 쓴 글 | chart-1", "series 고친 글 | 고친 글 수 | chart-5"];
const TABLE = ["data", "월 | 새 글 | 고친 글", "1월 | 3 | 4.5", "", "2월 | -1 | 1e2"];
const pie = (...lines: string[]) => ["chart pie", "label 언어", "value 비율", ...lines];
const bar = (...lines: string[]) => ["chart bar", "x 월", "series 글 | 글 | chart-1", ...lines];

/** 오류 하나마다의 글과 줄 번호. */
const BROKEN: [code: ChartDslErrorCode, line: number, source: string[], named?: string][] = [
	["first_line", 1, ["bar", "x 월"]],
	["unsupported_type", 1, ["chart radar"], "radar"],
	["pie_option", 4, pie("y-range 0 100", "data", "언어 | 비율", "ko | 1"), "y-range"],
	["pie_option", 5, pie("", "show-values", "data", "언어 | 비율", "ko | 1"), "show-values"],
	["pie_option", 4, pie("hide-grid", "data", "언어 | 비율", "ko | 1"), "hide-grid"],
	["pie_option", 4, pie("hide-y-axis", "data", "언어 | 비율", "ko | 1"), "hide-y-axis"],
	["series_duplicate", 4, bar("series 글 | 또 | chart-2", "data", "월 | 글"), "글"],
	["series_color", 4, bar("series 댓글 | 댓글 | red", "data", "월 | 글")],
	["series_format", 4, bar("series 댓글 | 댓글", "data", "월 | 글")],
	["series_format", 4, bar("series | 댓글 | chart-2", "data", "월 | 글")],
	["series_format", 4, bar("series 댓글 | | chart-2", "data", "월 | 글")],
	["first_line", 1, ["a chart bar"]],
	["first_line", 1, ["chart bar 막대"]],
	["unknown_header", 4, bar("show-values yes", "data", "월 | 글"), "show-values yes"],
	["unknown_header", 4, bar("x", "data", "월 | 글"), "x"],
	["unknown_header", 4, bar("y-range", "data", "월 | 글"), "y-range"],
	["unknown_header", 4, bar("series", "data", "월 | 글"), "series"],
	["unknown_header", 5, bar("", "legend top", "data", "월 | 글"), "legend top"],
	["unknown_header", 4, bar("constructor 글", "data", "월 | 글"), "constructor 글"],
	["data_required", 4, bar("show-values")],
	["data_header_required", 5, bar("data", "")],
	["number_empty", 7, bar("data", "월 | 글", "1월 | 3", "2월 |"), "글"],
	["number_empty", 6, bar("data", "월 | 글", "1월"), "글"],
	["number_invalid", 9, bar("data", "월 | 글", "1월 | 3", "", "", "2월 | 많음"), "글"],
	["number_empty", 7, pie("data", "언어 | 비율", "", "ko |"), "비율"],
	["y_range_order", 4, bar("y-range 100 50", "data", "월 | 글")],
	["y_range_order", 4, bar("y-range 50 50", "data", "월 | 글")],
	["y_range_number", 4, bar("y-range 0 많이", "data", "월 | 글")],
	["y_range_format", 4, bar("y-range 0", "data", "월 | 글")],
	["x_required", 2, ["chart bar", "series 글 | 글 | chart-1", "data", "월 | 글"]],
	["series_required", 3, ["chart bar", "x 월", "data", "월 | 글"]],
	["series_header_keys", 5, bar("data", "월 | 댓글")],
	["pie_label_required", 2, ["chart pie", "value 비율", "data", "언어 | 비율"]],
	["pie_value_required", 3, ["chart pie", "label 언어", "data", "언어 | 비율"]],
	["pie_header_fields", 5, pie("data", "언어 | 몫")],
];

describe("차트 글", () => {
	it("BLK-CHT-1 4종 차트와 옵션이 정상 스펙으로 정규화된다", () => {
		for (const type of ["bar", "line", "area"]) {
			const options = ["show-values", "hide-grid", "", "hide-y-axis", "y-range 0  100"];
			// BLK-CHT-1.1
			expect(read(`chart  ${type}\r`, "x 월\r", ...SERIES, ...options, ...TABLE)).toEqual({
				errors: [],
				spec: {
					type,
					xKey: "월",
					data: [
						{ 월: "1월", "새 글": 3, "고친 글": 4.5 },
						{ 월: "2월", "새 글": -1, "고친 글": 100 },
					],
					series: [
						{ key: "새 글", label: "새로 쓴 글", colorToken: "chart-1" },
						{ key: "고친 글", label: "고친 글 수", colorToken: "chart-5" },
					],
					options: {
						showTooltip: true,
						showLegend: true,
						showValues: true,
						hideGrid: true,
						hideYAxis: true,
						yRange: { min: 0, max: 100 },
					},
				},
			});
		}
		// BLK-CHT-1.1
		expect(read(...bar("data", "월 | 글")).spec?.options).toEqual({
			showTooltip: true,
			showLegend: false,
			showValues: false,
			hideGrid: false,
			hideYAxis: false,
		});
		const slices = ["가", "나", "다", "라", "마", "바"];
		// BLK-CHT-1.2
		expect(read(...pie("data", "언어 | 비율", ...slices.map((name, index) => `${name} | ${index}`)))).toEqual({
			errors: [],
			spec: {
				type: "pie",
				labelKey: "언어",
				valueKey: "비율",
				data: slices.map((name, index) => ({
					언어: name,
					비율: index,
					fill: `var(--chart-${(index % 5) + 1})`,
				})),
				series: [],
				options: { showTooltip: true, showLegend: true },
			},
		});
		const one = read(...pie("data", "언어 | 비율", "ko | 1")).spec;
		// BLK-CHT-1.2
		expect([one?.options.showLegend, one?.data[0]?.fill]).toEqual([false, "var(--chart-1)"]);
		// BLK-CHT-1.2
		expect(chartColor("chart-1")).toBe("var(--monti-chart-1, var(--chart-1))");
	});

	it("BLK-CHT-2 문법 오류마다 빈 줄을 건너뛰지 않은 원본 줄 번호와 오류 코드·한국어 메시지를 돌려준다", () => {
		// BLK-CHT-2.1
		expect(read(...bar("legend top")).errors.map(({ code, line }) => [code, line])).toEqual([
			["unknown_header", 4],
			["data_required", 4],
		]);
		for (const [code, line, source, named] of BROKEN) {
			const { spec, errors } = read(...source);
			// BLK-CHT-2.1
			expect([spec, errors.map((error) => [error.code, error.line])]).toEqual([undefined, [[code, line]]]);
			const message = errors.map(chartErrorMessage).join("");
			// BLK-CHT-2.2
			expect([/[가-힣]/.test(message), message.includes(named ?? ""), /[{}]/.test(message)]).toEqual([
				true,
				true,
				false,
			]);
		}
	});

	it("BLK-CHT-3 프로토타입 속성 이름의 열 헤더도 프로토타입을 오염시키지 않고 자체 속성으로 보존한다", () => {
		const names = ["constructor", "toString"];
		const { spec } = read(
			"chart bar",
			"x __proto__",
			...names.map((name) => `series ${name} | ${name} | chart-1`),
			"data",
			`__proto__ | ${names.join(" | ")}`,
			"1월 | 3 | 4",
		);
		// BLK-CHT-3.1
		expect(Object.entries(spec?.data[0] ?? {})).toEqual([
			["__proto__", "1월"],
			["constructor", 3],
			["toString", 4],
		]);
		const own = read("chart bar", "x 월", "series __proto__ | 값 | chart-1", "data", "월 | __proto__", "1월 | 3");
		// BLK-CHT-3.1
		expect(Object.entries(own.spec?.data[0] ?? {})).toEqual([
			["월", "1월"],
			["__proto__", 3],
		]);
		// BLK-CHT-3.1
		expect([Object.keys(Object.prototype), typeof {}.toString]).toEqual([[], "function"]);
	});
});
