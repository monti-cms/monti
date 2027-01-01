import { expect, it } from "vitest";
import { normalizeMediaFolder } from "./folder.ts";
import { parseInboxViewMode } from "./view-mode.ts";

it("INB-ADM-27 미디어 폴더 옵션과 저장된 보기 방식의 잘못된 값을 거절하거나 되돌린다", () => {
	// INB-ADM-27.1
	expect([normalizeMediaFolder(undefined), normalizeMediaFolder(" scraps ")]).toEqual(["inbox", "scraps"]);
	for (const blank of ["", "   "]) {
		// INB-ADM-27.1
		expect(() => normalizeMediaFolder(blank)).toThrow("mediaFolder에는 빈 이름을 쓸 수 없다");
	}
	// INB-ADM-27.2
	expect([null, "", "grid", "masonry", "list"].map(parseInboxViewMode)).toEqual([
		"masonry",
		"masonry",
		"masonry",
		"masonry",
		"list",
	]);
});
