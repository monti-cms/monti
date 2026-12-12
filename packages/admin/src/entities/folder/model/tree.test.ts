import { describe, expect, it } from "vitest";
import type { Folder } from "../../../data/types.ts";
import { fixturesOf } from "../../../fixtures/scenarios.ts";
import { buildFolderTree, collectionRows, folderPath, mediaFolderItems } from "./tree.ts";

const folder = (id: string, parent_id: string | null, scope = "posts"): Folder => ({
	id,
	scope,
	name: id,
	parent_id,
	created_at: new Date(0),
});

const folders = [folder("a", null), folder("a-1", "a"), folder("a-1-x", "a-1"), folder("b", null)];

describe("폴더 트리", () => {
	it("맨 위 폴더 밑에 그 안의 폴더를 깊이 2로 펼치고 세 번째 단계는 보이지 않는다", () => {
		const rows = buildFolderTree(folders, (id) => id.length);
		expect(rows.map((row) => [row.id, row.depth, row.count])).toEqual([
			["a", 1, 1],
			["a-1", 2, 3],
			["b", 1, 1],
		]);
	});

	it("폴더에서 맨 위까지의 길을 맨 위부터 돌려주고, 없는 폴더면 빈 길이다", () => {
		expect(folderPath(folders, "a-1-x").map((item) => item.id)).toEqual(["a", "a-1", "a-1-x"]);
		expect(folderPath(folders, undefined)).toEqual([]);
	});

	it("컬렉션 줄은 스키마 차례 · 보이는 이름 · 아이콘 · 글 수 · 폴더를 가진다", () => {
		const fixtures = fixturesOf("default");
		const rows = collectionRows(fixtures);
		expect(rows.map((row) => row.name)).toEqual(Object.keys(fixtures.schema.collections));
		const posts = rows.find((row) => row.name === "posts");
		expect(posts?.count).toBe(fixtures.entries.filter((entry) => entry.collection === "posts").length);
		expect(posts?.icon).toBe("document");
		expect(rows.find((row) => row.name === "tags")?.icon).toBe("tag");
		const scoped = fixtures.folders.filter((item) => item.scope === "posts" && item.parent_id === null);
		expect(posts?.folders.filter((item) => item.depth === 1).map((item) => item.id)).toEqual(
			scoped.map((item) => item.id),
		);
	});

	it("미디어 폴더 줄의 수는 그 폴더에 바로 든 파일 수다", () => {
		const fixtures = fixturesOf("default");
		for (const row of mediaFolderItems(fixtures)) {
			expect(row.count).toBe(fixtures.media.filter((file) => file.folder_id === row.id).length);
		}
		expect(mediaFolderItems({ folders, media: [] })).toEqual([]);
	});
});
