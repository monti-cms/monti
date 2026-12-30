import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode, Schema } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import type { Block } from "../../../../data/types.ts";
import type { SiteRegistry } from "../../model/block-registry.ts";
import { docToTiptap } from "../../model/doc-adapter.ts";
import { bodyEnd } from "./block-edits.ts";
import { blockIdsIn, newBlockId } from "./block-id.ts";
import { restoreFootnotes } from "./footnote-tree.ts";

// 원문 블록 하나를 번역 본문에 그대로 넣는다. 이어진 번역 블록이 있으면 그 자리를 덮어쓰고, 없으면 새 블록으로 넣는다.

export interface PutSource {
	/** 넣을 원문 말단 블록. */
	block: Block;
	/** 덮어쓸 번역 블록 `id`. 본문에 없으면 새로 넣는다. */
	targetId?: string;
	/** 새로 넣을 때 이 번역 블록이 든 맨 바깥 블록 바로 뒤에 넣는다. */
	afterBlockId?: string;
}

/** `id` 블록의 자리. */
function positionOf(doc: ProseMirrorNode, id: string): number | null {
	let found: number | null = null;
	doc.descendants((node, pos) => {
		if (found !== null) return false;
		if (node.attrs.blockId === id) found = pos;
		return found === null;
	});
	return found;
}

/** 원문 블록을 `id`를 붙인 편집기 노드로. 각주는 각주 자리 안의 각주 노드다. */
function nodeOf(schema: Schema, { blocks, marks }: SiteRegistry, block: Block, id: string): ProseMirrorNode {
	const json = docToTiptap({ blocks: [{ ...structuredClone(block), id }] }, blocks, marks);
	const [first, section] = json.content ?? [];
	const node = block.type === "footnote" ? section?.content?.[0] : first;
	return schema.nodeFromJSON(node);
}

/** 본문이 빈 문단 하나뿐인지. */
const isBlank = (doc: ProseMirrorNode) =>
	doc.childCount === 1 && doc.firstChild?.type.name === "paragraph" && doc.firstChild.content.size === 0;

/** `id` 블록이 든 맨 바깥 본문 블록 바로 뒤의 자리. 각주 자리 안이면 없다. */
function afterTopBlock(doc: ProseMirrorNode, id: string): number | null {
	let at: number | null = null;
	doc.forEach((child, offset) => {
		if (at !== null || child.type.name === "footnoteSection") return;
		const inside = child.attrs.blockId === id || positionOf(child, id) !== null;
		if (inside) at = offset + child.nodeSize;
	});
	return at;
}

function insertNew(tr: Transaction, node: ProseMirrorNode, afterBlockId: string | undefined): void {
	if (node.type.name === "footnote") {
		restoreFootnotes(tr, [node]);
		return;
	}
	if (afterBlockId === undefined && isBlank(tr.doc)) {
		tr.replaceWith(0, tr.doc.firstChild?.nodeSize ?? 0, node);
		return;
	}
	const after = afterBlockId === undefined ? null : afterTopBlock(tr.doc, afterBlockId);
	tr.insert(after ?? bodyEnd(tr.doc), node);
}

/** 원문 블록을 되돌리기 한 번으로 넣거나 덮어쓰고, 그 번역 블록의 `id`를 돌려준다. */
export function putSourceBlock(
	editor: Editor,
	registry: SiteRegistry,
	{ block, targetId, afterBlockId }: PutSource,
): string | null {
	const { state } = editor;
	const at = targetId === undefined ? null : positionOf(state.doc, targetId);
	const id = at !== null && targetId !== undefined ? targetId : newBlockId(blockIdsIn(state.doc));
	const node = nodeOf(state.schema, registry, block, id);
	const tr = closeHistory(state.tr);
	const old = at === null ? null : state.doc.nodeAt(at);
	if (at !== null && old) tr.replaceWith(at, at + old.nodeSize, node);
	else insertNew(tr, node, afterBlockId);
	// 그 자리에 둘 수 없는 블록이라 본문이 그대로면 잇지 않는다.
	if (!tr.docChanged) return null;
	editor.view.dispatch(tr.scrollIntoView());
	// 이어서 친 글이 같은 되돌리기에 묶이지 않게 뒤도 끊는다.
	editor.view.dispatch(closeHistory(editor.state.tr));
	return positionOf(editor.state.doc, id) === null ? null : id;
}
