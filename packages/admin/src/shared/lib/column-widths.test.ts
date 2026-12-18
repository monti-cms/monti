import { describe, expect, it } from "vitest";
import { resizePair } from "./column-widths.ts";

const weights = { status: 120, title: 540, tags: 200, series: 200, created_at: 120 };
const total = (map: Readonly<Record<string, number>>) => Object.values(map).reduce((sum, value) => sum + value, 0);

describe("resizePair", () => {
	it("회귀: 두 열 밖의 비중과 비중 합계를 지킨다", () => {
		const start = { weights, leftPx: 483, rightPx: 179, leftMin: 120, rightMin: 80 };
		const next = resizePair(start, "title", "tags", -30);
		expect(next.status).toBe(120);
		expect(next.series).toBe(200);
		expect(next.created_at).toBe(120);
		expect(total(next)).toBeCloseTo(total(weights), 9);
		expect(next.title).toBeLessThan(540);
	});

	it("회귀: 오른쪽 열이 이미 최소 폭이면 그쪽으로 끌어도 비중을 바꾸지 않는다", () => {
		const start = { weights, leftPx: 164, rightPx: 80, leftMin: 120, rightMin: 80 };
		expect(resizePair(start, "title", "tags", 30)).toBe(weights);
	});

	it("회귀: 두 열의 폭이 최소 폭 합보다 좁으면 비중을 바꾸지 않는다", () => {
		const start = { weights, leftPx: 100, rightPx: 70, leftMin: 120, rightMin: 80 };
		expect(resizePair(start, "title", "tags", -10)).toBe(weights);
	});

	it("회귀: 최소 폭에 걸린 열을 1px 끌면 비중이 끈 거리만큼만 바뀐다(첫 끌기에 튀지 않는다)", () => {
		const start = { weights, leftPx: 100, rightPx: 164, leftMin: 100, rightMin: 120 };
		const next = resizePair(start, "status", "title", 1);
		expect(next.status).toBeCloseTo(120 + 660 / 264, 9);
		expect(next.title).toBeCloseTo(540 - 660 / 264, 9);
	});
});
