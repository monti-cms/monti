import { describe, expect, it } from "vitest";
import { columnShares, insertShare, moveBorder, removeShare, savedShares } from "./table-columns.ts";

const total = (shares: readonly number[] | null) =>
	Math.round((shares ?? []).reduce((sum, share) => sum + share, 0) * 10) / 10;

describe("본문 표의 열 폭", () => {
	it("저장된 폭은 합이 100인 소수 한 자리 몫으로 맞추고, 남는 몫은 가장 넓은 열이 받는다", () => {
		expect(savedShares([1, 1, 2], 3)).toEqual([25, 25, 50]);
		expect(savedShares([1, 2, 3], 3)).toEqual([16.7, 33.3, 50]);
		expect(savedShares([1, 1, 1], 3)).toEqual([33.4, 33.3, 33.3]);
		expect(savedShares([1, 100_000], 2)).toEqual([0.1, 99.9]);
	});

	it("열 수가 다르거나 양수가 아닌 값이 하나라도 있으면 저장된 폭을 쓰지 않고 똑같이 나눈다", () => {
		const broken = [null, undefined, "50,50", [50], [50, 25, 25], [0, 100], [-10, 110], [Number.POSITIVE_INFINITY, 1]];
		expect(broken.map((widths) => savedShares(widths, 2))).toEqual(broken.map(() => null));
		expect(columnShares(null, 4)).toEqual([25, 25, 25, 25]);
		expect(columnShares([30, 70], 2)).toEqual([30, 70]);
	});

	it("열을 더하면 새 열이 똑같이 나눈 몫을 받고 나머지는 비율대로 줄고, 빼면 나머지가 비율대로 나눠 받는다", () => {
		expect(insertShare([20, 80], 2, 1)).toEqual([13.3, 33.3, 53.4]);
		expect(removeShare([20, 20, 60], 3, 1)).toEqual([25, 75]);
		expect([insertShare(null, 2, 1), removeShare(null, 3, 1)]).toEqual([null, null]);
	});

	it("경계를 옮기면 그 두 열끼리만 주고받고 합은 100이다", () => {
		const moved = moveBorder([20, 30, 50], 1, 45);
		expect([moved, total(moved)]).toEqual([[20, 45, 35], 100]);
		expect(moveBorder([20, 30, 50], 0, 10)).toEqual([10, 40, 50]);
	});
});
