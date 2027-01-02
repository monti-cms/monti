import { expect, it, vi } from "vitest";
import { dateTime, shortDate } from "../../../shared/i18n/format.ts";

it("ADM-LST-54 올해가 아닌 글의 날짜에 연도를 표시한다", () => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date(2027, 0, 1, 0, 30));
	try {
		const samples = [
			new Date(2024, 10, 14, 12),
			new Date(2027, 10, 14, 12),
			new Date(2028, 10, 14, 12),
			new Date(2026, 11, 31, 23, 59),
			new Date(2027, 0, 1, 0, 1),
		];
		const results = (["ko", "en"] as const).map((language) =>
			samples.flatMap((date) => [shortDate(date, language), shortDate(date.toISOString(), language)]),
		);
		// ADM-LST-54.1
		expect({ results, fullDate: dateTime(samples[1], "en").includes("2027") }).toEqual({
			results: [
				[
					"2024. 11. 14",
					"2024. 11. 14",
					"11. 14",
					"11. 14",
					"2028. 11. 14",
					"2028. 11. 14",
					"2026. 12. 31",
					"2026. 12. 31",
					"01. 01",
					"01. 01",
				],
				[
					"11/14/2024",
					"11/14/2024",
					"11/14",
					"11/14",
					"11/14/2028",
					"11/14/2028",
					"12/31/2026",
					"12/31/2026",
					"01/01",
					"01/01",
				],
			],
			fullDate: true,
		});
	} finally {
		vi.useRealTimers();
	}
});
