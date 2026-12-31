import { describe, expect, it } from "vitest";
import { columnsGridTemplate, parseColumnWidths } from "./index";

describe("열 너비", () => {
	it("BLK-COL-1 유효한 열 너비 비율 문자열을 숫자 배열과 그리드 템플릿으로 변환한다", () => {
		const two = parseColumnWidths("60,40", 2);
		// BLK-COL-1.1
		expect([two, columnsGridTemplate(two, 2)]).toEqual([[60, 40], "minmax(0, 60fr) minmax(0, 40fr)"]);
		const three = parseColumnWidths(" 1.5 , 2.5 , 1 ", 3);
		// BLK-COL-1.2
		expect([three, columnsGridTemplate(three, 3)]).toEqual([
			[1.5, 2.5, 1],
			"minmax(0, 1.5fr) minmax(0, 2.5fr) minmax(0, 1fr)",
		]);
	});

	it("BLK-COL-2 잘못된 비율 문자열·CSS 주입 문자열·비정상 배열은 균등 분할로 안전하게 폴백한다", () => {
		const broken: [string | undefined, number][] = [
			["", 2],
			["", 1],
			[undefined, 2],
			["60,40", 3],
			["-10,50", 2],
			["0,100", 2],
			["NaN,50", 2],
			["Infinity,50", 2],
			["60,40; background:url(x)", 2],
		];
		// BLK-COL-2.1
		expect(broken.map(([value, count]) => parseColumnWidths(value, count))).toEqual(broken.map(() => null));
		const refused = [null, [0, 50], [-1, 50], [Number.NaN, 50], [Number.POSITIVE_INFINITY, 50], [60]];
		// BLK-COL-2.2
		expect(refused.map((widths) => columnsGridTemplate(widths, 2))).toEqual(
			refused.map(() => "repeat(2, minmax(0, 1fr))"),
		);
	});

	it("BLK-COL-3 열 개수가 0 이하이면 빈 템플릿을 돌려준다", () => {
		const counts = [0, -1];
		// BLK-COL-3.1
		expect(counts.map((count) => [parseColumnWidths("60,40", count), columnsGridTemplate([60, 40], count)])).toEqual([
			[null, ""],
			[null, ""],
		]);
		// BLK-COL-3.1
		expect([parseColumnWidths("", 0), columnsGridTemplate(null, 0), columnsGridTemplate([], 0)]).toEqual([
			null,
			"",
			"",
		]);
	});
});
