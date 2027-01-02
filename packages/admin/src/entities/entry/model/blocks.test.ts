import type { Block } from "@monti-cms/core";
import { describe, expect, it } from "vitest";
import { blockText, collectBlockTexts } from "./blocks.ts";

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
	it("블록의 글자만 잇고 글이 아닌 조각은 버린다", () => {
		const block: Block = {
			id: "b",
			type: "paragraph",
			content: [...text("앞"), { type: "hardBreak" } as never, ...text("뒤")],
		};
		expect(blockText(block)).toEqual(["앞뒤"]);
		expect(blockText({ id: "e", type: "divider" })).toEqual([]);
	});

	it("트리의 비어 있지 않은 줄을 읽는 차례로 모은다", () => {
		expect(collectBlockTexts(tree)).toEqual(["첫 문단", "이전"]);
	});
});
