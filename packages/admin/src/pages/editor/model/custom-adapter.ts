import type { Block } from "../../../data/types.ts";
import { type CustomBlock, customNodeName, customNodeOf } from "./block-registry.ts";
import { type InlineNode, tiptapToInlines } from "./inline-adapter.ts";
import type { TiptapNode } from "./tiptap-json.ts";

// 등록된 맞춤 블록과 그 전용 편집 노드 사이의 변환. 속성은 노드의 `attrs`에 통째로 담아 모르는 속성도 잃지 않는다.

/** 블록이 정의대로 글 · 자식을 담고 있는지. 아니면 원형 그대로 보존해야 한다. */
function isWellFormed({ content, children }: Block, { holds, children: allowed }: CustomBlock): boolean {
	if (content !== undefined && (holds !== "text" || !Array.isArray(content))) return false;
	if (children === undefined) return true;
	return holds === "blocks" && Array.isArray(children) && children.every(({ type }) => allowed?.includes(type) ?? true);
}

/**
 * 맞춤 블록을 전용 노드로 바꾼다. 담을 수 없으면 `null`이다. 자식을 가리지 않는 블록은 비어 있으면 빈 문단을 담고, 자식을 정한 블록은
 * 빈 채로 두며 자식 하나라도 제 노드가 되지 못하면 통째로 담지 않는다.
 */
export function customToTiptap(
	block: Block,
	custom: CustomBlock,
	{
		toNode,
		toInlines,
		emptyParagraph,
	}: {
		toNode: (child: Block) => TiptapNode;
		toInlines: (content: readonly InlineNode[] | undefined) => TiptapNode[] | undefined;
		emptyParagraph: () => TiptapNode;
	},
): TiptapNode | null {
	if (!isWellFormed(block, custom)) return null;
	const node: TiptapNode = {
		type: customNodeName(custom),
		attrs: { blockId: block.id, attrs: block.attrs ? structuredClone(block.attrs) : null },
	};
	if (custom.holds === "nothing") return node;
	if (custom.holds === "text") {
		const content = toInlines(block.content);
		return content ? { ...node, content } : node;
	}
	const content = (block.children ?? []).map(toNode);
	if (custom.children) {
		if (content.some((child) => child.type === "montiRawBlock")) return null;
		return content.length > 0 ? { ...node, content } : node;
	}
	return { ...node, content: content.length > 0 ? content : [emptyParagraph()] };
}

/** 맞춤 블록의 노드를 블록으로 바꾼다. 다른 노드면 `null`이다. */
export function customNodeToBlock(
	node: TiptapNode,
	id: string,
	toBlocks: (nodes: readonly TiptapNode[] | undefined) => Block[],
): Block | null {
	const custom = customNodeOf(node.type);
	if (!custom) return null;
	const attrs = node.attrs?.attrs as Record<string, unknown> | null | undefined;
	const block: Block = { id, type: custom.type, ...(attrs ? { attrs: structuredClone(attrs) } : {}) };
	if (custom.holds === "nothing") return block;
	return custom.holds === "text"
		? { ...block, content: tiptapToInlines(node.content) }
		: { ...block, children: toBlocks(node.content) };
}
