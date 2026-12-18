import { describe, expect, it } from "vitest";
import { computeColumnWidthPercents } from "./data-table.tsx";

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
