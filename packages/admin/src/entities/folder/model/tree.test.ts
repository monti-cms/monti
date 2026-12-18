import { describe, expect, it } from "vitest";
import type { Folder } from "../../../data/types.ts";
import { folderPath } from "./tree.ts";

const folder = (id: string, parent_id: string | null, scope = "posts"): Folder => ({
	id,
	scope,
	name: id,
	parent_id,
	created_at: new Date(0),
});

const folders = [folder("a", null), folder("a-1", "a"), folder("a-1-x", "a-1"), folder("b", null)];

describe("폴더 트리", () => {
	it("폴더에서 맨 위까지의 길을 맨 위부터 돌려주고, 없는 폴더면 빈 길이다", () => {
		expect(folderPath(folders, "a-1-x").map((item) => item.id)).toEqual(["a", "a-1", "a-1-x"]);
		expect(folderPath(folders, undefined)).toEqual([]);
	});
});
