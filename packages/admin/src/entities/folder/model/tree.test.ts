import { describe, expect, it } from "vitest";
import type { Folder } from "../../../data/types.ts";
import { folderPath, indexFolderTree } from "./tree.ts";

const folder = (id: string, parent_id: string | null, scope = "posts"): Folder => ({
	id,
	scope,
	name: id,
	parent_id,
	created_at: new Date(0).toISOString(),
});

const folders = [folder("a", null), folder("a-1", "a"), folder("a-1-x", "a-1"), folder("b", null)];

describe("폴더 트리", () => {
	it("폴더에서 맨 위까지의 길을 맨 위부터 돌려주고, 없는 폴더면 빈 길이다", () => {
		expect(folderPath(folders, "a-1-x").map((item) => item.id)).toEqual(["a", "a-1", "a-1-x"]);
		expect(folderPath(folders, undefined)).toEqual([]);
	});
});

describe("폴더 옮기기 창의 트리", () => {
	it("옮길 폴더 자신과 모든 하위 폴더를 막는다(목록에서 하위가 먼저 나와도)", () => {
		expect(indexFolderTree(folders.toReversed()).blockedIds(["a"])).toEqual(new Set(["a", "a-1", "a-1-x"]));
		expect(indexFolderTree(folders).blockedIds(["b"])).toEqual(new Set(["b"]));
		expect(indexFolderTree(folders).blockedIds(["a-1", "b"])).toEqual(new Set(["a-1", "a-1-x", "b"]));
		expect(indexFolderTree(folders).blockedIds([])).toEqual(new Set());
	});

	it("부모 바로 아래에 하위 폴더를 깊이와 부모 이름을 붙여 펼친다", () => {
		const shuffled = [folder("a-1-x", "a-1"), folder("b", null), folder("a", null), folder("a-1", "a")];
		expect(
			indexFolderTree(shuffled)
				.rows()
				.map((row) => [row.folder.id, row.depth, row.parentName]),
		).toEqual([
			["b", 0, undefined],
			["a", 0, undefined],
			["a-1", 1, "a"],
			["a-1-x", 2, "a-1"],
		]);
	});

	it("부모보다 자식이 먼저 오는 깊은 트리에서도 들여쓰기와 이동 금지 대상을 잃지 않는다", () => {
		const chain = Array.from({ length: 12_000 }, (_, i) => folder(String(i), i === 0 ? null : String(i - 1)));
		const tree = indexFolderTree(chain.toReversed());
		expect(tree.rows().at(-1)).toEqual({ folder: chain.at(-1), depth: chain.length - 1, parentName: "11998" });
		expect(tree.blockedIds(["1"])).toEqual(new Set(chain.slice(1).map((item) => item.id)));
	});

	it("부모가 목록에 없거나 서로를 부모로 가리키는 폴더도 빠뜨리지 않고 맨 위에 한 번씩 보인다", () => {
		const orphan = folder("o", "없음");
		const loop = [folder("x", "y"), folder("y", "x")];
		expect(indexFolderTree([orphan, ...loop]).rows()).toEqual(
			[orphan, ...loop].map((item) => ({ folder: item, depth: 0 })),
		);
		expect(indexFolderTree(loop).blockedIds(["x"])).toEqual(new Set(["x", "y"]));
	});
});
