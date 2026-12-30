import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { EditorState, type Plugin } from "@tiptap/pm/state";
import { getSchema } from "@tiptap/react";
import { describe, expect, it } from "vitest";
import { siteBlocks } from "../../../../fixtures/custom-blocks.ts";
import { ko } from "../../../../shared/i18n/ko.ts";
import { blockRegistry } from "../../model/block-registry.ts";
import { docToTiptap } from "../../model/doc-adapter.ts";
import { uniqueBlockIds } from "./block-id.ts";
import { duplicateBlock } from "./block-transforms.ts";
import { createEditorExtensions } from "./extensions.ts";

const registry = blockRegistry(siteBlocks);

/** 맞춤 블록 안의 id까지 문서 차례대로. */
function idsIn(node: ProseMirrorNode): unknown[] {
	const ids: unknown[] = [node.attrs.blockId];
	node.descendants((child) => {
		if (child.isBlock) ids.push(child.attrs.blockId);
	});
	return ids;
}

describe("맞춤 블록 id", () => {
	it("ADM-CBL-14 맞춤 블록을 복제 · 붙여넣기하면 원본 id를 유지하고 새 블록과 중첩 자식에 겹치지 않는 고유 id를 부여한다", () => {
		const schema = getSchema(createEditorExtensions(ko, registry));
		const blocks = [
			{
				id: "tabs",
				type: "tabs",
				children: [
					{ id: "tab-1", type: "tab", attrs: { label: "npm" }, children: [{ id: "p-1", type: "paragraph" }] },
					{ id: "tab-2", type: "tab", attrs: { label: "pnpm" }, children: [{ id: "p-2", type: "paragraph" }] },
				],
			},
		];
		const plugins: Plugin[] = [uniqueBlockIds(registry)];
		const start = EditorState.create({ doc: schema.nodeFromJSON(docToTiptap({ blocks }, registry)), plugins });
		const original = start.doc.child(0);

		const duplicating = start.tr;
		duplicateBlock(duplicating, 0);
		const duplicated = start.apply(duplicating);
		// 붙여넣기는 원본 앞에도 할 수 있다.
		const pasted = duplicated.apply(duplicated.tr.insert(0, original));

		const [front, kept, copy] = pasted.doc.children.map(idsIn);
		// ADM-CBL-14.1
		expect(kept).toEqual(["tabs", "tab-1", "p-1", "tab-2", "p-2"]);
		const fresh = [...(front ?? []), ...(copy ?? [])];
		// ADM-CBL-14.2
		expect(fresh.filter((id) => typeof id !== "string" || id === "")).toEqual([]);
		// ADM-CBL-14.2
		expect(new Set([...fresh, ...(kept ?? [])]).size).toBe(15);
	});
});
