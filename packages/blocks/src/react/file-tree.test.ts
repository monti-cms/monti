import { describe, expect, it } from "vitest";
import { ancestorsOf, buildTree, filesOf, normalizePath, parsePath } from "./model/file-tree";

describe("코드 탐색기의 파일 트리", () => {
	it("BLK-VIS-1 파일 경로 목록을 등장 순서대로 정규화된 폴더·파일 트리로 만들고 잘못되거나 충돌하는 경로는 유실 없이 분리한다", () => {
		const paths: [path: string, hasCode: boolean][] = [
			["./src//app/page.tsx", true],
			["src/app/layout.tsx", true],
			["docs/", false],
			["README.md", false],
			["", true],
			["../secret.ts", true],
			["src/../a.ts", true],
			["src/dir/", true],
			["src/app/page.tsx", true],
			["src/app", true],
			["src/app/page.tsx/child.ts", true],
		];
		const { nodes, rejected } = buildTree(paths.map(([path, hasCode]) => ({ path, hasCode })));
		// BLK-VIS-1.1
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
		// BLK-VIS-1.1
		expect(filesOf(nodes).map(({ path }) => path)).toEqual(["src/app/page.tsx", "src/app/layout.tsx", "README.md"]);
		// BLK-VIS-1.1
		expect(ancestorsOf("src/app/page.tsx")).toEqual(["src", "src/app"]);
		// BLK-VIS-1.1
		expect(["./src//app/page.tsx", " /src/./app/ "].map(normalizePath)).toEqual(["src/app/page.tsx", "src/app"]);
		// BLK-VIS-1.1
		expect(["./src//app/page.tsx", " docs/ "].map(parsePath)).toEqual([
			{ segments: ["src", "app", "page.tsx"], isFolder: false },
			{ segments: ["docs"], isFolder: true },
		]);
		// BLK-VIS-1.2
		expect(rejected).toEqual([4, 5, 6, 7, 8, 9, 10]);
		// BLK-VIS-1.2
		expect(["../secret.ts", "src/../a.ts", "", "./"].map(normalizePath)).toEqual([null, null, null, null]);
	});
});
