import { describe, expect, it } from "vitest";
import type { Folder } from "../../../data/types.ts";
import { childFolders, listingRows, NO_LISTING } from "./shelf.ts";

const folder = (id: string, name: string, parent_id: string | null = null): Folder => ({
	id,
	scope: "posts",
	name,
	parent_id,
	created_at: new Date(0).toISOString(),
});

describe("폴더 선반", () => {
	it("직속 하위 폴더만 이름순으로, 숫자는 크기대로 돌려준다", () => {
		const folders = [
			folder("b", "폴더 10"),
			folder("x", "안쪽", "b"),
			folder("a", "폴더 2"),
			folder("c", "가을"),
			folder("d", "폴더 1"),
		];
		expect(childFolders(folders, null).map((item) => item.name)).toEqual(["가을", "폴더 1", "폴더 2", "폴더 10"]);
		expect(childFolders(folders, "b").map((item) => item.id)).toEqual(["x"]);
	});

	it("폴더 묶음과 항목을 상위 폴더로 · 하위 폴더 · 항목 차례로 잇는다", () => {
		const sub = folder("f1", "소식");
		expect(listingRows({ inSubfolder: true, parentFolderId: "root", folders: [sub] }, ["p1", "p2"])).toEqual([
			{ kind: "parent", parentFolderId: "root" },
			{ kind: "folder", folder: sub },
			{ kind: "item", item: "p1" },
			{ kind: "item", item: "p2" },
		]);
		expect(listingRows(NO_LISTING, ["p1"])).toEqual([{ kind: "item", item: "p1" }]);
	});
});
