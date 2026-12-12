import type { Block } from "@monti-cms/core";
import { describe, expect, it } from "vitest";
import {
	blockText,
	collectBlockTexts,
	findBlockInTree,
	mutateBlockListInTree,
	updateBlockInTree,
	withText,
} from "./blocks.ts";

const text = (value: string) => [{ type: "text" as const, text: value }];

const tree: Block[] = [
	{ id: "p-1", type: "paragraph", content: text("첫 문단") },
	{
		id: "list-1",
		type: "bulletList",
		children: [
			{ id: "li-1", type: "listItem", content: text("이전") },
			{ id: "li-2", type: "listItem", content: text("  ") },
		],
	},
];

describe("본문 블록 트리", () => {
	it("자식 블록 안까지 id로 블록을 찾고, 없으면 undefined다", () => {
		expect(findBlockInTree(tree, "li-1")?.content).toEqual(text("이전"));
		expect(findBlockInTree(tree, "없음")).toBeUndefined();
	});

	it("자식 블록 하나를 바꾸고 바뀌지 않은 가지는 같은 객체로 둔다", () => {
		const updated = updateBlockInTree(tree, "li-1", (block) => withText(block, "이후"));
		expect(updated[1]?.children?.[0]?.content).toEqual(text("이후"));
		expect(updated[0]).toBe(tree[0]);
		expect(tree[1]?.children?.[0]?.content).toEqual(text("이전"));
	});

	it("블록이 속한 형제 배열을 바꾸고 바뀌었는지 알린다", () => {
		const split = mutateBlockListInTree(tree, "li-1", (list, index) => [
			...list.slice(0, index + 1),
			{ id: "li-new", type: "listItem", content: text("새 항목") },
			...list.slice(index + 1),
		]);
		expect(split.changed).toBe(true);
		expect(split.blocks[1]?.children?.map((block) => block.id)).toEqual(["li-1", "li-new", "li-2"]);

		const missing = mutateBlockListInTree(tree, "없음", (list) => [...list]);
		expect(missing).toEqual({ blocks: tree, changed: false });
	});

	it("블록의 글자만 잇고 글이 아닌 조각은 버린다", () => {
		const block: Block = {
			id: "b",
			type: "paragraph",
			content: [...text("앞"), { type: "hardBreak" } as never, ...text("뒤")],
		};
		expect(blockText(block)).toBe("앞뒤");
		expect(blockText({ id: "e", type: "divider" })).toBe("");
	});

	it("트리의 비어 있지 않은 줄을 읽는 차례로 모은다", () => {
		expect(collectBlockTexts(tree)).toEqual(["첫 문단", "이전"]);
	});
});
