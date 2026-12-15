import { closeHistory } from "@tiptap/pm/history";
import type { NodeType, Node as ProseMirrorNode, ResolvedPos } from "@tiptap/pm/model";
import { TextSelection, type Transaction } from "@tiptap/pm/state";

/** 블록이 들어갈 수 없는 자리: 안에 글줄만 담는 블록. */
const INLINE_ONLY = new Set(["codeBlock", "table", "tableRow", "tableCell", "footnote", "footnoteSection"]);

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

/** `pos`에 블록을 넣고, 이어서 글을 쓸 수 있게 바로 아래에 문단이 있게 한다. 넣은 블록 다음 자리를 돌려준다. */
export function insertBlockAt(tr: Transaction, pos: number, node: ProseMirrorNode): number {
	closeHistory(tr).insert(pos, node);
	const next = pos + node.nodeSize;
	const paragraph = node.type.schema.nodes.paragraph;
	if (paragraph && tr.doc.resolve(next).nodeAfter?.type !== paragraph) tr.insert(next, paragraph.create());
	return next;
}

/** 커서 자리에 블록을 넣고 커서를 아래 문단에 둔다. */
export function insertBlock(tr: Transaction, node: ProseMirrorNode): void {
	const next = insertBlockAt(tr, blockSpot(tr.selection.$from, node.type), node);
	tr.setSelection(TextSelection.create(tr.doc, next + 1)).scrollIntoView();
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
