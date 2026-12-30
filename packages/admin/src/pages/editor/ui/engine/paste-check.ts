import { Fragment, type Node as ProseMirrorNode, type ResolvedPos, Slice } from "@tiptap/pm/model";
import type { Block } from "../../../../data/types.ts";
import type { BlockDefinitions } from "../../model/block-registry.ts";
import { nodeToBlock } from "../../model/doc-adapter.ts";
import { isPastableBlock } from "../../model/pasted-block.ts";
import type { TiptapNode } from "../../model/tiptap-json.ts";
import { isCustom } from "./block-edits.ts";

/** `$at`에 놓일 블록을 감싼 블록의 단계 수. 커서가 있는 글줄은 세지 않는다. */
function outerDepth($at: ResolvedPos): number {
	let count = 0;
	for (let depth = $at.depth; depth > 0; depth--) {
		const node = $at.node(depth);
		if (!node.isTextblock && "blockId" in node.attrs) count++;
	}
	return count;
}

/** 저장할 수 없는 맞춤 블록과 원형 보존 블록을 뺀 노드. 그래서 비게 된 목록 · 인용도 뺀다. */
function savable(node: ProseMirrorNode, definitions: BlockDefinitions, baseDepth: number): ProseMirrorNode | null {
	if (isCustom(node) || node.type.name === "montiRawBlock") {
		const block = nodeToBlock(node.toJSON() as TiptapNode) as Block;
		// id는 넣는 순간 새로 받으므로 없어도 된다.
		return isPastableBlock(block, { definitions, baseDepth }) ? node : null;
	}
	if (node.isTextblock || node.isLeaf || !("blockId" in node.attrs)) return node;
	const kept = savableNodes(node.content, definitions, baseDepth + 1);
	if (kept.eq(node.content)) return node;
	return kept.childCount > 0 ? node.copy(kept) : null;
}

const savableNodes = (nodes: Fragment, definitions: BlockDefinitions, baseDepth: number): Fragment =>
	Fragment.from(nodes.content.flatMap((node) => savable(node, definitions, baseDepth) ?? []));

/** 붙여넣을 조각에서, `$at`에 놓으면 저장할 수 없는 맞춤 블록을 뺀다. 뺀 것이 없으면 조각을 그대로 돌려준다. */
export function dropUnsavable(slice: Slice, $at: ResolvedPos, definitions: BlockDefinitions): Slice {
	const kept = savableNodes(slice.content, definitions, outerDepth($at));
	return kept.eq(slice.content) ? slice : new Slice(kept, 0, 0);
}
