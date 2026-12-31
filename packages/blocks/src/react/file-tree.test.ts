import { describe, expect, it } from "vitest";
import { ancestorsOf, buildTree, filesOf, normalizePath, parsePath } from "./model/file-tree";

type Entry = [path: string, hasCode: boolean];
const treeOf = (entries: readonly Entry[]) => buildTree(entries.map(([path, hasCode]) => ({ path, hasCode })));

describe("코드 탐색기의 파일 트리", () => {
	it("BLK-TRE-1 정상 파일 경로와 빈 폴더를 등장 순서대로 정규화된 트리로 만든다", () => {
		const { nodes, rejected } = treeOf([
			["./src//app/page.tsx", true],
			["src/app/layout.tsx", true],
			["docs/", false],
			["README.md", false],
		]);
		// BLK-TRE-1.1
		expect(nodes).toEqual([
			{
				kind: "folder",
				name: "src",
				path: "src",
				children: [
					{
						kind: "folder",
						name: "app",
						path: "src/app",
						children: [
							{ kind: "file", name: "page.tsx", path: "src/app/page.tsx", index: 0, selectable: true },
							{ kind: "file", name: "layout.tsx", path: "src/app/layout.tsx", index: 1, selectable: true },
						],
					},
				],
			},
			{ kind: "folder", name: "docs", path: "docs", children: [] },
			{ kind: "file", name: "README.md", path: "README.md", index: 3, selectable: false },
		]);
		// BLK-TRE-1.1
		expect(rejected).toEqual([]);
		// BLK-TRE-1.1
		expect(["./src//app/page.tsx", " docs/ "].map(parsePath)).toEqual([
			{ segments: ["src", "app", "page.tsx"], isFolder: false },
			{ segments: ["docs"], isFolder: true },
		]);
		// BLK-TRE-1.2
		expect(filesOf(nodes).map(({ path }) => path)).toEqual(["src/app/page.tsx", "src/app/layout.tsx", "README.md"]);
		// BLK-TRE-1.2
		expect(ancestorsOf("src/app/page.tsx")).toEqual(["src", "src/app"]);
		// BLK-TRE-1.2
		expect(["./src//app/page.tsx", " /src/./app/ "].map(normalizePath)).toEqual(["src/app/page.tsx", "src/app"]);
	});

	it("BLK-TRE-2 비어 있거나 상위로 이탈하거나 중복·충돌하는 경로는 트리를 깨뜨리지 않고 분리한다", () => {
		const good: Entry = ["src/app/page.tsx", true];
		const { nodes, rejected } = treeOf([
			good,
			["", true],
			["../secret.ts", true],
			["src/../a.ts", true],
			["src/dir/", true],
			["src/app/page.tsx", true],
			["src/app", true],
			["src/app/page.tsx/child.ts", true],
		]);
		// BLK-TRE-2.1
		expect(rejected).toEqual([1, 2, 3, 4, 5, 6, 7]);
		// BLK-TRE-2.1
		expect(nodes).toEqual(treeOf([good]).nodes);
		// BLK-TRE-2.2
		expect(["../secret.ts", "src/../a.ts", "", "./"].map(normalizePath)).toEqual([null, null, null, null]);
	});
});
