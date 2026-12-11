import { describe, expect, it } from "vitest";
import { fullDate, rangeStart, shortDate } from "./date.ts";

const now = new Date(2026, 11, 11, 9, 41);

describe("날짜 꼴", () => {
	it("올해면 월. 일, 지난해면 해를 붙인다", () => {
		expect(shortDate(new Date(2026, 9, 5, 23, 0), now)).toBe("10. 05");
		expect(shortDate(new Date(2025, 2, 2), now)).toBe("25. 03. 02");
	});

	it("온전한 때는 해 · 월 · 일과 시각이다", () => {
		expect(fullDate(new Date(2026, 10, 14, 16, 54))).toBe("2026. 11. 14 16:54");
	});

	it("거르기의 시작은 오늘 0시부터 센다", () => {
		expect(rangeStart("today", now)).toEqual(new Date(2026, 11, 11));
		expect(rangeStart("7d", now)).toEqual(new Date(2026, 11, 5));
		expect(rangeStart("30d", now)).toEqual(new Date(2026, 10, 12));
	});
});
