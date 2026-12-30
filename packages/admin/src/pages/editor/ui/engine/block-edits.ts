import { closeHistory } from "@tiptap/pm/history";
import { Fragment, type NodeType, type Node as ProseMirrorNode, type ResolvedPos, Slice } from "@tiptap/pm/model";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";
import { customNodeOf } from "../../model/block-registry.ts";

/** 블록이 들어갈 수 없는 자리: 안에 글줄만 담는 블록. */
const INLINE_ONLY = new Set(["codeBlock", "table", "tableRow", "tableCell", "footnote", "footnoteSection"]);

export const isItem = (node: ProseMirrorNode) => node.type.name === "listItem" || node.type.name === "taskItem";

/** 사이트의 맞춤 블록인지. */
export const isCustom = (node: ProseMirrorNode) => customNodeOf(node.type.name) !== null;

/** `$at`을 감싼 것 중 블록을 넣을 수 없는 노드가 있는지. */
export function isInlineOnly($at: ResolvedPos): boolean {
	for (let depth = $at.depth; depth > 0; depth--) {
		if (INLINE_ONLY.has($at.node(depth).type.name)) return true;
	}
	return false;
}

/** 본문이 끝나는 자리. 뒤에는 각주 자리만 있다. */
export function bodyEnd(doc: ProseMirrorNode): number {
	const last = doc.lastChild;
	return doc.content.size - (last?.type.name === "footnoteSection" ? last.nodeSize : 0);
}

/** 목록이나 인용을 `count`개의 자식 뒤에서 갈랐을 때 뒤쪽의 속성. id는 앞쪽이 지키고, 번호 목록은 번호를 이어 간다. */
export function restAttrs({ attrs }: ProseMirrorNode, count: number): Record<string, unknown> {
	return { ...attrs, blockId: null, ...(typeof attrs.start === "number" ? { start: attrs.start + count } : {}) };
}

/** 글줄과 목록 항목, 글줄만 담는 블록은 쪼개지 않는다. */
const isWhole = (node: ProseMirrorNode) => node.isTextblock || isItem(node) || INLINE_ONLY.has(node.type.name);

/** `$at`을 감싼, 쪼개지 않을 것의 바깥 자리. 문단 맨 앞이면 그 앞, 아니면 뒤다. */
function besideWhole($at: ResolvedPos): number {
	let depth = 1;
	while (depth <= $at.depth && !isWhole($at.node(depth))) depth++;
	if (depth > $at.depth) return $at.pos;
	const first = $at.parent.type.name === "paragraph" && $at.pos - $at.start(depth) === $at.depth - depth;
	return first ? $at.before(depth) : $at.after(depth);
}

/** `$at`에서 `type`을 담을 수 있는 가장 안쪽 맞춤 블록의 깊이. 없으면 본문(0)이다. */
function homeDepth($at: ResolvedPos, type: NodeType): number {
	let depth = $at.depth;
	while (depth > 0 && !(isCustom($at.node(depth)) && $at.node(depth).contentMatchAt(0).matchType(type))) depth--;
	return depth;
}

/** `pos`에서 본문이나 `type`을 담는 맞춤 블록 바로 아래로 나온 자리. 목록이나 인용의 중간이면 그 자리에서 둘로 가른다. */
function openTop(tr: Transaction, pos: number, type: NodeType): number {
	let $at = tr.doc.resolve(besideWhole(tr.doc.resolve(pos)));
	const home = homeDepth($at, type);
	// `type`을 담지 못하는 맞춤 블록은 가르지 않고 그 뒤에 놓는다.
	for (let depth = home + 1; depth <= $at.depth; depth++) {
		if (isCustom($at.node(depth))) $at = tr.doc.resolve($at.after(depth));
	}
	while ($at.depth > home && ($at.parentOffset === 0 || $at.parentOffset === $at.parent.content.size)) {
		$at = tr.doc.resolve($at.parentOffset === 0 ? $at.before() : $at.after());
	}
	if ($at.depth === home) return home === 0 ? Math.min($at.pos, bodyEnd(tr.doc)) : $at.pos;
	const open = $at.depth - home;
	let before = Fragment.empty;
	let after = Fragment.empty;
	for (let depth = $at.depth; depth > home; depth--) {
		const node = $at.node(depth);
		before = Fragment.from(node.copy(before));
		after = Fragment.from(node.type.create(restAttrs(node, $at.index(depth)), after));
	}
	tr.step(new ReplaceStep($at.pos, $at.pos, new Slice(before.append(after), open, open), true));
	return $at.pos + open;
}

/** 목록이나 인용 안의 빈 문단을, 그것만 담은 항목 · 목록 · 인용까지 걷어낸다. 걷어낸 자리를 돌려준다. */
function clearEmptyLine(tr: Transaction, pos: number): number {
	const $at = tr.doc.resolve(pos);
	const { paragraph } = tr.doc.type.schema.nodes;
	if ($at.depth < 2 || $at.parent.type !== paragraph || $at.parent.content.size > 0) return pos;
	let depth = $at.depth;
	while (depth > 1 && $at.node(depth - 1).childCount === 1 && !isCustom($at.node(depth - 1))) depth--;
	const [from, to] = [$at.before(depth), $at.after(depth)];
	if (depth === 1) {
		tr.replaceWith(from, to, paragraph.create());
		return from + 1;
	}
	const index = $at.index(depth - 1);
	// 안에 다른 블록이 이어지는 항목의 첫 문단은 비어 있어도 남는다.
	if (!$at.node(depth - 1).canReplace(index, index + 1)) return pos;
	tr.delete(from, to);
	return from;
}

/** `$at`에 블록을 넣을 자리. 빈 문단이나 문단 맨 앞이면 그 앞, 글 중간이면 그 블록 뒤다. */
export function blockSpot($at: ResolvedPos, type: NodeType): number {
	for (let depth = $at.depth; depth > 0; depth--) {
		const container = $at.node(depth - 1);
		const index = $at.index(depth - 1);
		const atStart = depth === $at.depth && $at.parent.type.name === "paragraph" && $at.parentOffset === 0;
		if (atStart && container.canReplaceWith(index, index, type)) return $at.before(depth);
		if (container.canReplaceWith(index + 1, index + 1, type)) return $at.after(depth);
	}
	return Math.min($at.pos, bodyEnd($at.doc));
}

/**
 * `pos`에 블록을 넣고, 이어서 글을 쓸 수 있게 바로 아래에 문단이 있게 한다. 목록이나 인용 안이면 그것을 가르고 본문에 바로 놓는다. 그래야
 * 블록 손잡이가 붙는다. 맞춤 블록 안이면 가르지 않고 그 안에 놓는다. 넣은 블록 다음 자리를 돌려준다.
 */
export function insertBlockAt(tr: Transaction, pos: number, node: ProseMirrorNode): number {
	const at = openTop(closeHistory(tr), pos, node.type);
	tr.insert(at, node);
	const next = at + node.nodeSize;
	const paragraph = node.type.schema.nodes.paragraph;
	const $next = tr.doc.resolve(next);
	const canWrite = paragraph && $next.parent.canReplaceWith($next.index(), $next.index(), paragraph);
	if (canWrite && $next.nodeAfter?.type !== paragraph) tr.insert(next, paragraph.create());
	return next;
}

/**
 * 커서 자리에 블록들을 차례로 넣고 커서를 맨 아래 문단에 둔다. 커서가 빈 목록 항목이나 인용의 빈 줄에 있으면 블록이 그 줄을 대신한다.
 */
export function insertBlocks(tr: Transaction, nodes: readonly ProseMirrorNode[]): void {
	if (nodes.length === 0) return;
	let next = clearEmptyLine(tr, tr.selection.from);
	for (const node of nodes) next = insertBlockAt(tr, next, node);
	tr.setSelection(TextSelection.near(tr.doc.resolve(next))).scrollIntoView();
}

/** 커서 자리에 블록 하나를 넣는다. */
export function insertBlock(tr: Transaction, node: ProseMirrorNode): void {
	insertBlocks(tr, [node]);
}

/** `pos`의 블록을 지운다. 감싼 자리가 비면 안 되면 빈 문단을 남긴다. */
export function removeBlock(tr: Transaction, pos: number): void {
	const node = tr.doc.nodeAt(pos);
	const $pos = tr.doc.resolve(pos);
	const paragraph = tr.doc.type.schema.nodes.paragraph;
	if (!node || !paragraph) return;
	const end = pos + node.nodeSize;
	closeHistory(tr);
	if ($pos.parent.canReplace($pos.index(), $pos.index() + 1)) tr.delete(pos, end);
	else tr.replaceWith(pos, end, paragraph.create());
}
