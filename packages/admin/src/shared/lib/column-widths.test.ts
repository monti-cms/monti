import { describe, expect, it } from "vitest";
import {
	columnPercents,
	computeColumnWidthPercents,
	MIN_COL_PX,
	resizePair,
	sanitizeColumnSizing,
} from "./column-widths.ts";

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

describe("resizePair 비중 한계", () => {
	it("최소 폭이 없어도 두 열의 비중은 5 아래로 내려가지 않는다", () => {
		const start = { weights: { a: 10, b: 10 }, leftPx: 100, rightPx: 100, leftMin: 0, rightMin: 0 };
		expect([resizePair(start, "a", "b", 100), resizePair(start, "a", "b", -100)]).toEqual([
			{ a: 15, b: 5 },
			{ a: 5, b: 15 },
		]);
	});
});

describe("computeColumnWidthPercents", () => {
	const specs = [
		{ id: "status", size: 120, minPx: 88 },
		{ id: "title", size: 540, minPx: 120 },
		{ id: "tags", size: 200, minPx: 80 },
		{ id: "updated_at", size: 120, minPx: 88 },
	];

	it("회귀: 900px 좁은 표에서 상태·수정일 열이 최소 88px 아래로 잘리지 않고 남는 폭만 제목·태그에 배분한다", () => {
		const availablePx = 480;
		const percents = computeColumnWidthPercents(specs, availablePx);
		expect(((percents.status ?? 0) / 100) * availablePx).toBeGreaterThanOrEqual(87.9);
		expect(((percents.updated_at ?? 0) / 100) * availablePx).toBeGreaterThanOrEqual(87.9);
		expect(((percents.tags ?? 0) / 100) * availablePx).toBeGreaterThanOrEqual(79.9);
		expect(((percents.title ?? 0) / 100) * availablePx).toBeGreaterThan(200);
	});

	it("회귀: 1440px 넓은 표에서는 기본 비율을 그대로 유지한다", () => {
		const percents = computeColumnWidthPercents(specs, 1080);
		expect(percents.status).toBeCloseTo(12.24, 1);
		expect(percents.title).toBeCloseTo(55.1, 1);
		expect(percents.tags).toBeCloseTo(20.41, 1);
		expect(percents.updated_at).toBeCloseTo(12.24, 1);
	});

	it("회귀: 가용 폭이 최소 폭 합계보다 작아져도 하한 비율대로 점진 축소해 급격한 폭 감소를 막는다", () => {
		const fiveCols = [
			{ id: "status", size: 120, minPx: 100 },
			{ id: "title", size: 540, minPx: 120 },
			{ id: "tags", size: 200, minPx: 80 },
			{ id: "slug", size: 200, minPx: 80 },
			{ id: "updated_at", size: 120, minPx: 92 },
		];
		const percents = computeColumnWidthPercents(fiveCols, 471);
		expect(((percents.status ?? 0) / 100) * 471).toBeCloseTo(99.8, 0);
		expect(((percents.updated_at ?? 0) / 100) * 471).toBeCloseTo(91.8, 0);
	});
});

describe("computeColumnWidthPercents 경계", () => {
	const three = [
		{ id: "a", size: 100, minPx: 100 },
		{ id: "b", size: 300, minPx: 250 },
		{ id: "c", size: 600, minPx: 0 },
	];

	it("표 폭을 아직 모르면 최소 폭을 보지 않고 비중대로 나눈다", () => {
		const shares = { a: 10, b: 30, c: 60 };
		expect([computeColumnWidthPercents(three), computeColumnWidthPercents(three, 0)]).toEqual([shares, shares]);
	});

	it("한 열을 최소 폭에 고정한 탓에 다른 열이 최소 폭 아래로 내려가면 그 열도 고정하고 나머지만 다시 나눈다", () => {
		// 800px에서 `a`(80px)를 100px에 고정하면 `b`가 240px에서 233px로 줄어 250px에 고정된다.
		expect(computeColumnWidthPercents(three, 800)).toEqual({ a: 12.5, b: 31.25, c: 56.25 });
	});

	it("표 폭이 최소 폭의 합과 같으면 모든 열이 제 최소 폭이다", () => {
		expect(computeColumnWidthPercents(three.slice(0, 2), 350)).toEqual({ a: 28.57, b: 71.43 });
	});

	it("표 폭이 최소 폭의 합보다 훨씬 좁으면 비중과 상관없이 최소 폭의 비율대로 나눈다", () => {
		const items = [
			{ id: "a", size: 900, minPx: 100 },
			{ id: "b", size: 100, minPx: 300 },
		];
		expect(computeColumnWidthPercents(items, 200)).toEqual({ a: 25, b: 75 });
	});
});

describe("저장된 열 비중", () => {
	it("정한 비중이 없는 열은 기본 비중으로, 최소 폭이 없는 열은 공통 최소 폭으로 나눈다", () => {
		const columns = [
			{ id: "a", defaultSize: 100 },
			{ id: "b", defaultSize: 100, minPx: 300 },
			{ id: "c", defaultSize: 100 },
		];
		expect(columnPercents(columns, { c: 800 }, undefined)).toEqual({ a: 10, b: 10, c: 80 });
		expect(columnPercents(columns, { c: 800 }, 1000)).toEqual({ a: MIN_COL_PX / 10, b: 30, c: 62 });
	});

	it("저장 범위(5~10000) 안의 수만 소수 한 자리로 남기고 나머지는 버린다", () => {
		const broken = { text: "120", nan: Number.NaN, low: 4.9, high: 10_000.1, min: 5, max: 10_000, some: 120.16 };
		expect(sanitizeColumnSizing(broken as unknown as Record<string, number>)).toEqual({
			min: 5,
			max: 10_000,
			some: 120.2,
		});
		expect(sanitizeColumnSizing()).toEqual({});
	});
});
