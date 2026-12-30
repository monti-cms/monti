import { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { getSchema } from "@tiptap/react";
import { describe, expect, it } from "vitest";
import type { Block } from "../../../../data/types.ts";
import { ko } from "../../../../shared/i18n/ko.ts";
import { NO_CUSTOM_BLOCKS } from "../../model/block-registry.ts";
import { docToTiptap, tiptapToDoc } from "../../model/doc-adapter.ts";
import { markRegistry } from "../../model/mark-registry.ts";
import type { TiptapDoc } from "../../model/tiptap-json.ts";
import { createEditorExtensions } from "./extensions.ts";
import { applyCustomMark, customMarkResults, markAround, markAt, removeCustomMark } from "./mark-edits.ts";

const registry = markRegistry([{ type: "color" }, { type: "tooltip" }, { type: "highlight" }]);
const schema = getSchema(createEditorExtensions(ko, NO_CUSTOM_BLOCKS, registry));

type Content = NonNullable<Block["content"]>;
const text = (value: string, ...marks: { type: string; [name: string]: unknown }[]) =>
	({ type: "text", text: value, ...(marks.length > 0 ? { marks } : {}) }) as Content[number];

/** 문단 하나짜리 본문. 글자의 자리는 1부터다. */
function stateOf(...content: Content) {
	const doc = docToTiptap({ blocks: [{ id: "p-1", type: "paragraph", content }] }, NO_CUSTOM_BLOCKS, registry);
	return EditorState.create({ doc: ProseMirrorNode.fromJSON(schema, doc) });
}
const contentOf = (doc: ProseMirrorNode) => tiptapToDoc(doc.toJSON() as TiptapDoc).blocks[0]?.content;

const TIP = { type: "tooltip", text: "도움말", extra: "keep" };
const BOLD = { type: "bold" };

describe("맞춤 마크 하나의 자리", () => {
	it("회귀: 속성까지 같은 마크가 이어지는 데까지를 하나로 보고, 끝에 놓인 커서에서도 찾는다", () => {
		const state = stateOf(text("앞"), text("가", TIP), text("나", TIP, BOLD), text("다", { ...TIP, text: "다른 말" }));
		expect([1, 2, 3, 4, 5, 99].map((pos) => markAround(state, pos, "tooltip"))).toEqual([
			null,
			{ from: 2, to: 4 },
			{ from: 2, to: 4 },
			{ from: 4, to: 5 },
			{ from: 4, to: 5 },
			null,
		]);
	});

	it("회귀: 겹친 마크에서는 받는 것 가운데 가장 짧게 걸린 것을 고른다", () => {
		const color = { type: "color", color: "red" };
		const state = stateOf(text("가나", color), text("다라", color, TIP, { type: "highlight" }), text("마"));
		const typeAt = (pos: number, accepted: string[]) => markAt(state, pos, (type) => accepted.includes(type));
		expect([
			typeAt(2, ["color", "tooltip"]),
			typeAt(4, ["color", "tooltip"]),
			typeAt(4, ["color"]),
			typeAt(4, []),
			typeAt(6, ["color", "tooltip"]),
		]).toEqual(["color", "tooltip", "color", null, null]);
	});
});

describe("자리로 고치는 맞춤 마크", () => {
	it("회귀: 커서만 있어도 그 자리의 조각마다 속성을 합쳐 걸고, 뺀다", () => {
		const state = stateOf(text("가", TIP), text("나", TIP, BOLD), text("다"));
		const ranges = [{ from: 1, to: 3 }];
		expect(customMarkResults(state.doc, ranges, "tooltip", { text: "새 말" })).toEqual([
			{ text: "새 말", extra: "keep" },
			{ text: "새 말", extra: "keep" },
		]);

		const { tr } = state;
		applyCustomMark(tr, ranges, "tooltip", { text: "새 말" });
		const next = { ...TIP, text: "새 말" };
		expect(contentOf(tr.doc)).toEqual([text("가", next), text("나", BOLD, next), text("다")]);

		removeCustomMark(tr, ranges, "tooltip");
		expect(contentOf(tr.doc)).toEqual([text("가"), text("나", BOLD), text("다")]);
	});
});
