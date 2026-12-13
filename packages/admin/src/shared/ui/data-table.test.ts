import { describe, expect, it } from "vitest";
import { computeAdjacentColumnWidths } from "./data-table.tsx";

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
});
