import { describe, expect, it } from "vitest";
import { headerCheckState, moveRequest } from "./mixed-selection.ts";

describe("폴더와 항목을 함께 고르기", () => {
	it("고를 수 있는 줄이 없으면 전체 선택이 켜지지 않고, 보이지 않는 것을 고른 것은 세지 않는다", () => {
		expect(headerCheckState([], new Set())).toBe("none");
		expect(headerCheckState([{ id: "f" }, { id: "p" }], new Set(["다른 글"]))).toBe("none");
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
