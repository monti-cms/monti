import { describe, expect, it } from "vitest";
import { computeAdjacentColumnWidths, computeColumnWidthPercents } from "./data-table.tsx";

describe("computeAdjacentColumnWidths", () => {
	it("회귀: 일반 표 폭에서 인접한 두 열만 1:1 픽셀로 조절하고 나머지 열은 건드리지 않는다", () => {
		const base = { status: 120, title: 500, tags: 200, updated_at: 120 };
		const next = computeAdjacentColumnWidths(base, "title", "tags", 40, 80);
		expect(next).toEqual({ status: 120, title: 540, tags: 160, updated_at: 120 });
	});

	it("회귀: 900px 좁은 표에서 80px 미만 열이 있어도 첫 드래그 시 점프하지 않고 현재 하한을 유지한다", () => {
		const narrow = { status: 60, title: 270, tags: 100, updated_at: 60 };
		const movedMiddle = computeAdjacentColumnWidths(narrow, "title", "tags", 10, 80);
		expect(movedMiddle).toEqual({ status: 60, title: 280, tags: 90, updated_at: 60 });

		const movedNarrowEdge = computeAdjacentColumnWidths(narrow, "status", "title", 10, 80);
		expect(movedNarrowEdge).toEqual({ status: 70, title: 260, tags: 100, updated_at: 60 });

		const shrunkNarrowEdge = computeAdjacentColumnWidths(narrow, "status", "title", -20, 80);
		expect(shrunkNarrowEdge).toEqual({ status: 60, title: 270, tags: 100, updated_at: 60 });
	});

	it("회귀: 열별 최소 폭(상태 100px · 제목 120px)을 넘겨 줄이려 해도 하한에서 멈춘다", () => {
		const base = { status: 120, title: 500, tags: 200, updated_at: 120 };
		const shrunkStatus = computeAdjacentColumnWidths(base, "status", "title", -200, 100, 120);
		expect(shrunkStatus).toEqual({ status: 100, title: 520, tags: 200, updated_at: 120 });

		const shrunkTitle = computeAdjacentColumnWidths(base, "status", "title", 500, 100, 120);
		expect(shrunkTitle).toEqual({ status: 500, title: 120, tags: 200, updated_at: 120 });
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
