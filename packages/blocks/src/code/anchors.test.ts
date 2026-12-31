import { describe, expect, it } from "vitest";
import { effect } from "../__test__/docs";
import { ensureAnchor, nextAnchorId, removeAnchor } from "./index";

const highlight = effect("highlight", 0, 1);
/** 이름이 아닌데 `id`가 붙은 줄 효과와, `id`가 없는 이름. 어느 쪽도 가리킬 수 없다. */
const lookalike = (id: string, start: number, end: number) => effect("highlight", start, end, { id });
const nameless = effect("anchor", 4, 6);
const anchor = (id: string, start: number, end: number) => effect("anchor", start, end, { id });

describe("앵커 할당 · 정리", () => {
	it("BLK-ANC-1 ensureAnchor는 정확히 같은 줄 범위에 이미 있는 앵커 ID를 재사용한다", () => {
		const effects = [highlight, lookalike("h", 0, 2), anchor("c8", 0, 1), anchor("c9", 1, 2), anchor("c1", 0, 2)];
		// BLK-ANC-1.1
		expect(ensureAnchor(effects, { start: 0, end: 2 })).toEqual({ id: "c1", lines: effects });
	});

	it("BLK-ANC-2 ensureAnchor와 nextAnchorId는 기존 앵커와 예약된 끊긴 참조 ID를 건너뛰고 가장 작은 cN ID를 부여한다", () => {
		const effects = [anchor("c3", 3, 4), lookalike("c2", 0, 1), nameless];
		// BLK-ANC-2.1
		expect(ensureAnchor(effects, { start: 4, end: 6 }, ["c1"])).toEqual({
			id: "c2",
			lines: [...effects, anchor("c2", 4, 6)],
		});
		// BLK-ANC-2.1
		expect(ensureAnchor(effects, { start: 8, end: 9 }, ["c1", "c2"]).id).toBe("c4");
		// BLK-ANC-2.1
		expect(nextAnchorId(effects)).toBe("c1");
	});

	it("BLK-ANC-3 removeAnchor는 지정한 ID의 앵커만 제거하고 다른 앵커와 줄 효과를 보존한다", () => {
		const kept = [anchor("c3", 3, 4), highlight, lookalike("c1", 0, 2), nameless];
		// BLK-ANC-3.1
		expect(removeAnchor([anchor("c1", 0, 2), ...kept], "c1")).toEqual(kept);
	});
});
