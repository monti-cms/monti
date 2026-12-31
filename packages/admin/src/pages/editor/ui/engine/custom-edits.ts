import type { Node as ProseMirrorNode, Schema } from "@tiptap/pm/model";
import { type EditorState, NodeSelection, Selection, type Transaction } from "@tiptap/pm/state";
import { type BlockRegistry, type CustomBlock, childNodeName, customNodeName } from "../../model/block-registry.ts";
import { initialAttrs } from "../../model/zod-attrs.ts";
import { insertBlock, isCustom } from "./block-edits.ts";

// 맞춤 블록을 만들어 본문에 넣고, 커서를 감싼 맞춤 블록을 찾는 일.

type Attrs = Record<string, unknown>;

/** 자식 하나를 더할 때 할 일: 바로 넣거나, 속성이나 파일을 먼저 받는다. 자동으로 넣을 수 없으면 `null`이다. */
export function childStart(registry: BlockRegistry, type: string): "ready" | "needs-input" | "pick-media" | null {
	const custom = registry.get(type);
	if (!custom) return type === "image" || type === "file" ? "pick-media" : "ready";
	const { status } = initialAttrs(custom);
	return status === "unsupported" ? null : status;
}

/** `attrs`를 가진 새 맞춤 블록. 자식을 정한 블록은 바로 넣을 수 있는 첫 자식 하나를 함께 담는다. */
export function newCustomNode(
	schema: Schema,
	registry: BlockRegistry,
	custom: CustomBlock,
	attrs: Attrs = initialAttrs(custom).attrs,
	outer: readonly string[] = [],
): ProseMirrorNode | null {
	const own = { attrs: Object.keys(attrs).length > 0 ? attrs : null };
	const type = schema.nodes[customNodeName(custom)];
	if (!type) return null;
	if (!custom.children) return type.createAndFill(own);
	const within = [...outer, custom.type];
	const first = custom.children.find((child) => !within.includes(child) && childStart(registry, child) === "ready");
	return type.create(own, first ? newChildNode(schema, registry, first, within) : null);
}

/** 바로 넣을 수 있는 자식 하나. */
export function newChildNode(
	schema: Schema,
	registry: BlockRegistry,
	type: string,
	outer: readonly string[] = [],
): ProseMirrorNode | null {
	const custom = registry.get(type);
	if (custom) return newCustomNode(schema, registry, custom, undefined, outer);
	const name = childNodeName(registry, type);
	return (name && schema.nodes[name]?.createAndFill()) || null;
}

/** `pos`의 블록 안에 글이 있으면 첫 글줄에 커서를 두고, 없으면 블록을 고른다. */
export function enter(tr: Transaction, pos: number): void {
	const node = tr.doc.nodeAt(pos);
	if (!node) return;
	const inside = Selection.findFrom(tr.doc.resolve(pos + (node.isLeaf ? 0 : 1)), 1, true);
	const isInside = !node.isLeaf && inside && inside.from < pos + node.nodeSize;
	tr.setSelection(isInside ? inside : NodeSelection.create(tr.doc, pos)).scrollIntoView();
}

/** 커서 자리에 맞춤 블록을 넣고 이어서 고칠 수 있게 그 안으로 들어간다. */
export function insertCustom(tr: Transaction, node: ProseMirrorNode): void {
	insertBlock(tr, node);
	enter(tr, tr.selection.$from.before() - node.nodeSize);
}

/** `pos`에 있는 컨테이너의 끝에 자식들을 더하고 마지막 자식으로 들어간다. */
export function appendChildren(tr: Transaction, pos: number, nodes: readonly ProseMirrorNode[]): void {
	const container = tr.doc.nodeAt(pos);
	const last = nodes.at(-1);
	if (!container || !last) return;
	const end = pos + container.nodeSize - 1;
	tr.insert(end, nodes);
	enter(tr, tr.mapping.map(end) - last.nodeSize);
}

/** `pos`에 있는 컨테이너의 `index`번째 직계 자식과 그 자리. 없으면 `null`이다. */
export function childOf(
	container: ProseMirrorNode,
	pos: number,
	index: number,
): { pos: number; node: ProseMirrorNode } | null {
	const node = container.maybeChild(index);
	if (!node) return null;
	let at = pos + 1;
	for (let i = 0; i < index; i++) at += container.child(i).nodeSize;
	return { pos: at, node };
}

/** `pos`에 있는 컨테이너에서 커서나 고른 것이 통째로 든 직계 자식의 차례. 자식 사이에 있거나 여럿에 걸치면 `null`이다. */
export function childIndexAt({ from, to }: Selection, container: ProseMirrorNode, pos: number): number | null {
	let start = pos + 1;
	for (let i = 0; i < container.childCount; i++) {
		const end = start + container.child(i).nodeSize;
		const isBetween = from === to && (from === start || from === end);
		if (from >= start && to <= end) return isBetween ? null : i;
		start = end;
	}
	return null;
}

/** 고른 맞춤 블록이나 커서를 감싼 가장 안쪽 맞춤 블록. 글자를 골랐으면 서식 막대에 자리를 내주려고 없다고 본다. */
export function activeCustom({ selection }: EditorState): { pos: number; node: ProseMirrorNode } | null {
	if (selection instanceof NodeSelection) {
		return isCustom(selection.node) ? { pos: selection.from, node: selection.node } : null;
	}
	return selection.empty ? customAround(selection.$from) : null;
}

/** `$at`을 감싼 가장 안쪽 맞춤 블록. */
export function customAround($at: Selection["$from"]): { pos: number; node: ProseMirrorNode } | null {
	for (let depth = $at.depth; depth > 0; depth--) {
		if (isCustom($at.node(depth))) return { pos: $at.before(depth), node: $at.node(depth) };
	}
	return null;
}
