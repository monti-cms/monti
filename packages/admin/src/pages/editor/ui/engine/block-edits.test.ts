import { EditorState, TextSelection } from "@tiptap/pm/state";
import { getSchema } from "@tiptap/react";
import { describe, expect, it } from "vitest";
import type { Block } from "../../../../data/types.ts";
import { siteBlocks } from "../../../../fixtures/custom-blocks.ts";
import { ko } from "../../../../shared/i18n/ko.ts";
import { blockRegistry } from "../../model/block-registry.ts";
import { docToTiptap, tiptapToDoc } from "../../model/doc-adapter.ts";
import { insertBodyFragment } from "./block-edits.ts";
import { uniqueBlockIds } from "./block-id.ts";
import { createEditorExtensions } from "./extensions.ts";

const registry = blockRegistry(siteBlocks);
const schema = getSchema(createEditorExtensions(ko, registry));
const paragraph = (id: string, text = id): Block => ({ id, type: "paragraph", content: [{ type: "text", text }] });
const item = (id: string, child: Block): Block => ({ id, type: "listItem", children: [child] });
const code = (id: string): Block => ({ ...paragraph(id), type: "codeBlock", attrs: { language: "javascript" } });
const p1 = paragraph("q1");
const p2 = paragraph("q2");
const p3 = paragraph("q3");
const quote: Block = { id: "quote", type: "quote", children: [p1, p2, p3] };
const l1 = item("li1", paragraph("l1"));
const l2 = item("li2", paragraph("l2"));
const l3 = item("li3", paragraph("l3"));
const list: Block = { id: "list", type: "orderedList", attrs: { start: 5 }, children: [l1, l2, l3] };
const explorer: Block = { id: "explorer", type: "codeExplorer", children: [code("old-code")] };
const tabs: Block = {
	id: "tabs",
	type: "tabs",
	children: [{ id: "tab", type: "tab", attrs: { label: "old" }, children: [paragraph("tab-text")] }],
};
const note: Block = { ...paragraph("note"), type: "footnote" };
const base: Block[] = [quote, list, explorer, tabs, note];
const additions = [paragraph("new1"), paragraph("new2")];

function insertAt(id: string, blocks: Block[]) {
	const doc = schema.nodeFromJSON(docToTiptap({ blocks: base }, registry));
	let pos = -1;
	doc.descendants((node, offset) => {
		if (node.attrs.blockId === id) pos = offset + 2;
	});
	if (pos < 0) throw new Error("블록을 찾지 못했다");
	const state = EditorState.create({
		doc,
		selection: TextSelection.create(doc, pos),
		plugins: [uniqueBlockIds(registry)],
	});
	const fragment = schema.nodeFromJSON(docToTiptap({ blocks }, registry)).content;
	const tr = state.tr;
	const inserted = insertBodyFragment(tr, fragment, registry);
	const next = inserted ? state.apply(tr) : state;
	next.doc.check();
	return {
		inserted,
		blocks: tiptapToDoc(next.doc.toJSON()).blocks,
		unchanged: next.doc.eq(state.doc) && next.selection.eq(state.selection),
	};
}

describe("공용 본문 묶음 삽입", () => {
	it("ADM-EDT-76 인용문·목록·맞춤 블록·각주 경계에서 묶음을 함께 넣거나 거절한다", () => {
		const split = (id: string, parent: Block) => {
			const outcome = insertAt(id, additions);
			const index = outcome.blocks.findIndex((block) => block.id === parent.id);
			const before = outcome.blocks[index];
			const after = outcome.blocks[index + 3];
			return {
				inserted: outcome.inserted,
				before,
				batch: outcome.blocks.slice(index + 1, index + 3),
				after: after && { ...after, id: "new-container" },
				freshContainer: Boolean(after?.id && after.id !== parent.id && !base.some(({ id }) => id === after.id)),
			};
		};
		// ADM-EDT-76.1
		expect([split("q1", quote), split("q2", quote), split("l1", list), split("l2", list)]).toEqual([
			{
				inserted: true,
				before: { ...quote, children: [p1] },
				batch: additions,
				after: { ...quote, id: "new-container", children: [p2, p3] },
				freshContainer: true,
			},
			{
				inserted: true,
				before: { ...quote, children: [p1, p2] },
				batch: additions,
				after: { ...quote, id: "new-container", children: [p3] },
				freshContainer: true,
			},
			{
				inserted: true,
				before: { ...list, children: [l1] },
				batch: additions,
				after: { ...list, id: "new-container", attrs: { start: 6 }, children: [l2, l3] },
				freshContainer: true,
			},
			{
				inserted: true,
				before: { ...list, children: [l1, l2] },
				batch: additions,
				after: { ...list, id: "new-container", attrs: { start: 7 }, children: [l3] },
				freshContainer: true,
			},
		]);
		const twoCodes = [code("new-code1"), code("new-code2")];
		const both = insertAt("old-code", twoCodes);
		const mixed = insertAt("old-code", [twoCodes[0] as Block, additions[0] as Block]);
		const childOnly: Block = {
			id: "new-tab",
			type: "tab",
			attrs: { label: "new" },
			children: [paragraph("new-tab-text")],
		};
		const secondChild: Block = {
			id: "new-tab2",
			type: "tab",
			attrs: { label: "second" },
			children: [paragraph("new-tab2-text")],
		};
		const acceptedChildren = insertAt("tab-text", [childOnly, secondChild]);
		const rejected = insertAt("tab-text", [childOnly, additions[0] as Block]);
		// ADM-EDT-76.2
		expect(
			[both, mixed, acceptedChildren, rejected].map(({ inserted, blocks, unchanged }) => ({
				inserted,
				blocks,
				unchanged,
			})),
		).toEqual([
			{
				inserted: true,
				blocks: [quote, list, { ...explorer, children: [...(explorer.children ?? []), ...twoCodes] }, tabs, note],
				unchanged: false,
			},
			{ inserted: true, blocks: [quote, list, explorer, twoCodes[0], additions[0], tabs, note], unchanged: false },
			{
				inserted: true,
				blocks: [
					quote,
					list,
					explorer,
					{ ...tabs, children: [...(tabs.children ?? []), childOnly, secondChild] },
					note,
				],
				unchanged: false,
			},
			{ inserted: false, blocks: base, unchanged: true },
		]);
		const inNote = insertAt("note", additions);
		// ADM-EDT-76.3
		expect({ inserted: inNote.inserted, blocks: inNote.blocks }).toEqual({
			inserted: true,
			blocks: [quote, list, explorer, tabs, ...additions, note],
		});
	});
});
