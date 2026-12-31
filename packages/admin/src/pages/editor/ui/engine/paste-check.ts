import { Fragment, type Node as ProseMirrorNode, type ResolvedPos, Slice } from "@tiptap/pm/model";
import type { Block } from "../../../../data/types.ts";
import type { SiteRegistry } from "../../model/block-registry.ts";
import { docToTiptap, nodeToBlock } from "../../model/doc-adapter.ts";
import { isPastableBlock, type PastePlace } from "../../model/pasted-block.ts";
import type { TiptapNode } from "../../model/tiptap-json.ts";
import { isCustom } from "./block-edits.ts";

/** 붙여넣는 때 사이트가 등록해 둔 것. `definitions`는 편집기가 전용 노드로 다루지 않는 블록의 정의까지 담는다. */
export interface PasteSite extends SiteRegistry {
	definitions: NonNullable<PastePlace["definitions"]>;
}

/** `$at`에 놓일 블록을 감싼 블록의 단계 수. 커서가 있는 글줄은 세지 않는다. */
export function outerDepth($at: ResolvedPos): number {
	let count = 0;
	for (let depth = $at.depth; depth > 0; depth--) {
		const node = $at.node(depth);
		if (!node.isTextblock && "blockId" in node.attrs) count++;
	}
	return count;
}

/**
 * 원형 보존 블록을 문서를 열 때처럼 전용 노드로 되돌린다. 그 블록이 등록되지 않은 편집기에서 복사해 오면 원형으로 온다. 맞춤 블록이면 안에 든
 * 것을 되돌리고, 여기에도 등록되지 않은 블록은 그대로 둔다.
 */
function restored(node: ProseMirrorNode, site: PasteSite): ProseMirrorNode {
	if (node.type.name === "montiRawBlock") {
		const block = nodeToBlock(node.toJSON() as TiptapNode) as Block;
		if (!site.blocks.has(block.type)) return node;
		const [json] = docToTiptap({ blocks: [block] }, site.blocks, site.marks).content;
		return json && json.type !== node.type.name ? node.type.schema.nodeFromJSON(json) : node;
	}
	if (node.isTextblock || node.isLeaf) return node;
	const inner = Fragment.from(node.content.content.map((child) => restored(child, site)));
	return inner.eq(node.content) ? node : node.copy(inner);
}

/** 저장할 수 없는 맞춤 블록과 원형 보존 블록을 뺀 노드. 그래서 비게 된 목록 · 인용도 뺀다. */
function savable(node: ProseMirrorNode, site: PasteSite, baseDepth: number): ProseMirrorNode | null {
	if (isCustom(node) || node.type.name === "montiRawBlock") {
		const block = nodeToBlock(node.toJSON() as TiptapNode) as Block;
		// id는 넣는 순간 새로 받으므로 없어도 된다.
		const { definitions, marks } = site;
		return isPastableBlock(block, { definitions, marks, baseDepth }) ? restored(node, site) : null;
	}
	if (node.isTextblock || node.isLeaf || !("blockId" in node.attrs)) return node;
	const kept = savableNodes(node.content, site, baseDepth + 1);
	if (kept.eq(node.content)) return node;
	return kept.childCount > 0 ? node.copy(kept) : null;
}

const savableNodes = (nodes: Fragment, site: PasteSite, baseDepth: number): Fragment =>
	Fragment.from(nodes.content.flatMap((node) => savable(node, site, baseDepth) ?? []));

/**
 * 붙여넣을 조각에서, `$at`에 놓으면 저장할 수 없는 맞춤 블록을 뺀다. 원형 보존 블록은 되도록 전용 노드로 되돌린다. 달라진 것이 없으면 조각을 그대로 돌려준다.
 */
export function dropUnsavable(slice: Slice, $at: ResolvedPos, site: PasteSite): Slice {
	const kept = savableNodes(slice.content, site, outerDepth($at));
	if (kept.eq(slice.content)) return slice;
	// 양 끝의 글은 그대로면 커서 자리의 글에 이어지게 열어 둔다.
	const isKept = (end: "firstChild" | "lastChild") => kept[end] === slice.content[end];
	return new Slice(kept, isKept("firstChild") ? slice.openStart : 0, isKept("lastChild") ? slice.openEnd : 0);
}
