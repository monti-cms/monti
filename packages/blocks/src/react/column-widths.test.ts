import { describe, expect, it } from "vitest";
import { columnsGridTemplate, parseColumnWidths } from "./index";

describe("열 너비", () => {
	it("BLK-RCT-1 열 너비 문자열과 배열을 안전한 그리드 템플릿으로 변환하고, 0열·잘못된 입력·CSS 주입 문자열은 안전하게 폴백한다", () => {
		const two = parseColumnWidths("60,40", 2);
		const three = parseColumnWidths(" 1.5 , 2.5 , 1 ", 3);
		// BLK-RCT-1.1
		expect([two, three]).toEqual([
			[60, 40],
			[1.5, 2.5, 1],
		]);
		// BLK-RCT-1.1
		expect([columnsGridTemplate(two, 2), columnsGridTemplate(three, 3)]).toEqual([
			"minmax(0, 60fr) minmax(0, 40fr)",
			"minmax(0, 1.5fr) minmax(0, 2.5fr) minmax(0, 1fr)",
		]);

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
			["", 0],
			["60", -1],
		];
		// BLK-RCT-1.2
		expect(broken.map(([value, count]) => parseColumnWidths(value, count))).toEqual(broken.map(() => null));
		const refused = [null, [0, 50], [-1, 50], [Number.NaN, 50], [Number.POSITIVE_INFINITY, 50], [60]];
		// BLK-RCT-1.2
		expect(refused.map((widths) => columnsGridTemplate(widths, 2))).toEqual(
			refused.map(() => "repeat(2, minmax(0, 1fr))"),
		);
		// BLK-RCT-1.2
		expect([columnsGridTemplate(null, 0), columnsGridTemplate([], 0), columnsGridTemplate([60], -1)]).toEqual([
			"",
			"",
			"",
		]);
	});
});
