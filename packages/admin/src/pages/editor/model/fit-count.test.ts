import { expect, it } from "vitest";
import { fitCount } from "./fit-count.ts";

it("회귀: 다 들어가면 모두 세우고, 넘치면 `더 보기` 자리를 남기고 앞에서부터 세우며, 하나도 못 들어가면 `더 보기`만 세운다", () => {
	const fit = (room: number) => fitCount([50, 50, 50], { room, gap: 2, more: 28 });
	expect([154, 153, 132, 131, 80, 79, 10].map(fit)).toEqual([3, 2, 2, 1, 1, 0, 0]);
	expect(fitCount([], { room: 10, gap: 2, more: 28 })).toBe(0);
});
