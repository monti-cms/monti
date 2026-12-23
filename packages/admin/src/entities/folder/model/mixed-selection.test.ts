import { describe, expect, it } from "vitest";
import { moveRequest, selectRange } from "./mixed-selection.ts";

describe("폴더와 항목을 함께 고르기", () => {
	describe("구간 고르기", () => {
		const order = ["f1", "e1", "e2", "e3", "e4"];

		it("Shift를 누르지 않으면 누른 것만 바꾸고, 그것이 다음 구간의 기준이 된다", () => {
			expect(selectRange(order, new Set(["f1"]), "f1", "e2", true, false)).toEqual({
				selectedIds: new Set(["f1", "e2"]),
				anchorId: "e2",
			});
			expect(selectRange(order, new Set(["f1", "e2"]), "f1", "e2", false, false)).toEqual({
				selectedIds: new Set(["f1"]),
				anchorId: "e2",
			});
		});

		it("Shift를 누르면 기준부터 누른 것까지 어느 쪽으로든 고르고, 기준은 그대로다", () => {
			const forward = selectRange(order, new Set(["e1"]), "e1", "e3", true, true);
			expect(forward).toEqual({ selectedIds: new Set(["e1", "e2", "e3"]), anchorId: "e1" });
			const backward = selectRange(order, new Set(["e3"]), "e3", "f1", true, true);
			expect(backward).toEqual({ selectedIds: new Set(["f1", "e1", "e2", "e3"]), anchorId: "e3" });
		});

		it("끄는 구간은 구간만 풀고, 구간 밖에서 고른 것은 남긴다", () => {
			expect(selectRange(order, new Set(order), "e1", "e3", false, true)).toEqual({
				selectedIds: new Set(["f1", "e4"]),
				anchorId: "e1",
			});
			expect(selectRange(order, new Set(["e4"]), "f1", "e1", true, true).selectedIds).toEqual(
				new Set(["e4", "f1", "e1"]),
			);
		});

		it("기준이 없거나 화면에서 사라졌으면 누른 것만 바꾸고, 그것이 새 기준이 된다", () => {
			for (const anchor of [null, "사라진 글"]) {
				expect(selectRange(order, new Set(["e4"]), anchor, "e1", true, true)).toEqual({
					selectedIds: new Set(["e4", "e1"]),
					anchorId: "e1",
				});
			}
		});

		it("누른 것이 차례에 없으면 구간으로 보지 않고, 받은 선택은 고치지 않는다", () => {
			const before = new Set(["f1"]);
			expect(selectRange(order, before, "f1", "다른 글", true, true)).toEqual({
				selectedIds: new Set(["f1", "다른 글"]),
				anchorId: "다른 글",
			});
			expect(before).toEqual(new Set(["f1"]));
		});
	});

	it("모두 한 폴더에 있으면 그 폴더를, 흩어져 있으면 아무 폴더도 지금 자리로 보지 않는다", () => {
		expect(moveRequest([{ id: "f", parent_id: null }], [{ id: "p", folder_id: null }])).toEqual({
			folderIds: ["f"],
			itemIds: ["p"],
			from: null,
		});
		const scattered = [
			{ id: "p", folder_id: "a" },
			{ id: "q", folder_id: null },
		];
		expect(moveRequest([], scattered).from).toBeUndefined();
	});
});
