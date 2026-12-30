import { closeHistory } from "@tiptap/pm/history";
import { Fragment, type Node as ProseMirrorNode, type ResolvedPos, type Schema } from "@tiptap/pm/model";
import { NodeSelection, TextSelection, type Transaction } from "@tiptap/pm/state";
import { isCustom, isItem, removeBlock, restAttrs } from "./block-edits.ts";

// 블록 하나를 전환 · 이동 · 복제 · 삭제한다. 함수마다 트랜잭션 하나만 고치고 이력을 끊어, 되돌리기 한 번에 되돌아온다.

/** 글을 그대로 두고 서로 바꿀 수 있는 블록 종류. */
export type TurnKind =
	| "paragraph"
	| "h1"
	| "h2"
	| "h3"
	| "bulletList"
	| "orderedList"
	| "checklist"
	| "quote"
	| "codeBlock";

const LISTS: Record<string, TurnKind> = {
	bulletList: "bulletList",
	orderedList: "orderedList",
	taskList: "checklist",
};
const TURNABLE = new Set(["paragraph", "heading", "codeBlock", "blockquote", "listItem", "taskItem"]);
const ALIGNABLE = new Set(["paragraph", "heading", "blockquote"]);

export const isList = (node: ProseMirrorNode) => node.type.name in LISTS;

/** 다른 종류로 전환할 수 있는 블록인지. 이미지 · 파일 · 표 · 구분선은 아니다. */
export const canTurn = (node: ProseMirrorNode) => TURNABLE.has(node.type.name);

/** 글을 정렬할 수 있는 블록인지. 인용은 안의 글이 모두 따라온다. */
export const canAlign = (node: ProseMirrorNode) => ALIGNABLE.has(node.type.name);

/** 전환 목록에서 지금 블록의 종류. 목록 항목은 담긴 목록의 종류다. 목록에 없는 종류(4단계 이하 제목 등)면 `null`이다. */
export function kindOf(node: ProseMirrorNode, parent: ProseMirrorNode): TurnKind | null {
	if (isItem(node)) return LISTS[parent.type.name] ?? null;
	const { name } = node.type;
	if (name === "heading") return node.attrs.level <= 3 ? (`h${node.attrs.level}` as TurnKind) : null;
	if (name === "blockquote") return "quote";
	return name === "paragraph" || name === "codeBlock" ? name : null;
}

/** 블록의 글. 줄바꿈은 `\n`이다. */
const textOf = (node: ProseMirrorNode) =>
	node.textBetween(0, node.content.size, "\n", (leaf) => (leaf.type.name === "hardBreak" ? "\n" : ""));

/** 코드의 글을 줄바꿈이 있는 글줄로 바꾼다. */
function codeLines(node: ProseMirrorNode): Fragment {
	const { schema } = node.type;
	const lines = textOf(node).split("\n");
	return Fragment.from(
		lines.flatMap((line, index) => [
			...(index > 0 && schema.nodes.hardBreak ? [schema.nodes.hardBreak.create()] : []),
			...(line ? [schema.text(line)] : []),
		]),
	);
}

/** 글줄 블록을 문단이나 제목으로 바꾼다. 문단과 제목 사이에서는 추가 속성도 남긴다. 정렬은 따로 주지 않으면 그대로다. */
function asText(
	node: ProseMirrorNode,
	level: number | null,
	blockId: unknown,
	align: unknown = node.attrs.align ?? null,
): ProseMirrorNode {
	const { paragraph, heading } = node.type.schema.nodes;
	const type = level === null ? paragraph : heading;
	if (!type) return node;
	const isCode = node.type.name === "codeBlock";
	const extraAttrs = isCode ? null : node.attrs.extraAttrs;
	const attrs = { blockId, extraAttrs, align, ...(level === null ? {} : { level }) };
	return type.create(attrs, isCode ? codeLines(node) : node.content);
}

/** 블록들을 목록 항목의 내용으로 나눈다. 글줄 블록마다 새 항목이고, 이미지처럼 글이 없는 블록은 앞 항목에 붙는다. 항목은 정렬하지 않는다. */
function itemContents(schema: Schema, pieces: readonly ProseMirrorNode[]): ProseMirrorNode[][] {
	const items: ProseMirrorNode[][] = [];
	for (const piece of pieces) {
		const last = items.at(-1);
		if (piece.isTextblock) items.push([asText(piece, null, piece.attrs.blockId, null)]);
		else if (last) last.push(piece);
		else items.push([schema.nodes.paragraph?.create() as ProseMirrorNode, piece]);
	}
	return items;
}

/** 속성만 바꾼 같은 블록. */
const withAttrs = (node: ProseMirrorNode, attrs: Record<string, unknown>) =>
	node.type.create({ ...node.attrs, ...attrs }, node.content);

/** 전환해서 생기는 블록들. 맨 앞 블록이 `blockId`를 이어받고, 첫 글줄 뒤의 블록들은 그대로 뒤에 선다. */
function turned(source: ProseMirrorNode, kind: TurnKind, blockId: unknown): ProseMirrorNode[] {
	const { schema } = source.type;
	const { blockquote, codeBlock } = schema.nodes;
	const align = source.attrs.align ?? null;
	// 글줄 블록을 감싸면 바깥 블록이 id와 정렬을 이어받으므로 안쪽 문단은 새 id를 받는다. 인용을 풀면 안의 글이 정렬을 이어받는다.
	const pieces = source.isTextblock
		? [withAttrs(source, { blockId: null, align: null })]
		: source.content.content.map((piece) =>
				align && canAlign(piece) && !piece.attrs.align ? withAttrs(piece, { align }) : piece,
			);
	const [first, ...rest] = pieces;
	if (!first) return [];
	if (kind === "quote" && blockquote) {
		const inside = first.isTextblock ? [asText(first, null, first.attrs.blockId), ...rest] : pieces;
		return [blockquote.create({ blockId, align }, inside)];
	}
	if (kind === "codeBlock" && codeBlock) {
		const upTo = pieces.findIndex((piece) => !piece.isTextblock);
		const lines = upTo < 0 ? pieces : pieces.slice(0, upTo);
		const text = lines.map(textOf).join("\n");
		if (lines.length === 0) return pieces;
		return [codeBlock.create({ blockId }, text ? schema.text(text) : null), ...pieces.slice(lines.length)];
	}
	const list = schema.nodes[kind === "checklist" ? "taskList" : kind];
	const item = list?.contentMatch.defaultType;
	if (list && item && list.name in LISTS) {
		const contents = isItem(source) ? [pieces] : itemContents(schema, pieces);
		const items = contents.map((content) => item.create(null, content));
		return [list.create({ blockId }, items)];
	}
	const level = kind === "paragraph" ? null : Number(kind.slice(1));
	return first.isTextblock ? [asText(first, level, blockId, first.attrs.align ?? align), ...rest] : pieces;
}

/**
 * 목록을 `index`번째에서 둘로 가르고 그 사이에 `middle`을 세운다. `skip`개의 항목은 뺀다. 남은 앞 목록이 id를 지키고, 번호 목록은 뒤에서
 * 번호를 이어 간다.
 */
function cutList(list: ProseMirrorNode, index: number, skip: number, middle: readonly ProseMirrorNode[]) {
	const items = list.content.content;
	const before = items.slice(0, index);
	const after = items.slice(index + skip);
	const rest = before.length > 0 ? restAttrs(list, before.length) : list.attrs;
	return {
		nodes: [
			...(before.length > 0 ? [list.copy(Fragment.from(before))] : []),
			...middle,
			...(after.length > 0 ? [list.type.create(rest, after)] : []),
		],
		/** 목록 앞에서 `middle`까지의 거리. */
		offset: before.length > 0 ? list.copy(Fragment.from(before)).nodeSize : 0,
	};
}

/** `pos`의 블록 안 첫 글줄에 커서를 둔다. 통째로 고르는 블록이면 그 블록을 고른다. */
function selectBlock(tr: Transaction, pos: number, offset = Number.POSITIVE_INFINITY): void {
	const node = tr.doc.nodeAt(pos);
	if (node?.isAtom && NodeSelection.isSelectable(node)) {
		tr.setSelection(NodeSelection.create(tr.doc, pos));
		return;
	}
	const { $from } = TextSelection.near(tr.doc.resolve(pos + 1));
	tr.setSelection(TextSelection.create(tr.doc, $from.start() + Math.min(offset, $from.parent.content.size)));
}

/** `pos`의 블록을 `kind`로 바꾼다. 블록은 id를 지키고, 목록 항목이면 그 항목만 목록에서 나온다. */
export function turnInto(tr: Transaction, pos: number, kind: TurnKind): void {
	const node = tr.doc.nodeAt(pos);
	const $pos = tr.doc.resolve(pos);
	if (!node || !canTurn(node) || kindOf(node, $pos.parent) === kind) return;
	const { $from } = tr.selection;
	const caret = $from.pos > pos && $from.pos < pos + node.nodeSize ? $from.parentOffset : undefined;
	closeHistory(tr);
	let start = pos;
	if (isItem(node)) {
		const list = $pos.parent;
		const id = list.childCount === 1 ? list.attrs.blockId : node.attrs.blockId;
		const cut = cutList(list, $pos.index(), 1, turned(node, kind, id));
		start = $pos.before() + cut.offset;
		tr.replaceWith($pos.before(), $pos.after(), cut.nodes);
	} else {
		const next = turned(node, kind, node.attrs.blockId);
		// 자식을 정한 맞춤 블록 안에서는 그 자식이 될 수 있는 종류로만 바꾼다.
		if (!$pos.parent.canReplace($pos.index(), $pos.index() + 1, Fragment.from(next))) return;
		tr.replaceWith(pos, pos + node.nodeSize, next);
	}
	selectBlock(tr, start, caret);
}

/** 커서가 있는 글줄에서 전환할 블록의 자리. 목록 항목의 첫 글줄이면 그 항목이다. */
export function turnTarget($at: ResolvedPos): number {
	const inItem = $at.depth > 1 && isItem($at.node(-1)) && $at.index(-1) === 0;
	return $at.before(inItem ? -1 : undefined);
}

/** 같은 자리의 블록들 사이에서 한 칸 위(`-1`)나 아래(`1`)로 옮길 수 있는지. 각주 자리 아래로는 가지 않는다. */
export function canMove(doc: ProseMirrorNode, pos: number, step: -1 | 1): boolean {
	const $pos = doc.resolve(pos);
	const next = $pos.parent.maybeChild($pos.index() + step);
	return next !== null && next.type.name !== "footnoteSection";
}

/** `pos`의 블록을 한 칸 위나 아래로 옮긴다. */
export function moveBlock(tr: Transaction, pos: number, step: -1 | 1): void {
	const node = tr.doc.nodeAt(pos);
	if (!node || !canMove(tr.doc, pos, step)) return;
	const $pos = tr.doc.resolve(pos);
	const at = pos + step * $pos.parent.child($pos.index() + step).nodeSize;
	closeHistory(tr)
		.delete(pos, pos + node.nodeSize)
		.insert(at, node);
	selectBlock(tr, at);
	tr.scrollIntoView();
}

/** `pos`의 블록을 바로 아래에 하나 더 둔다. 겹친 id는 `BlockIdExtension`이 새 것으로 바꾼다. */
export function duplicateBlock(tr: Transaction, pos: number): void {
	const node = tr.doc.nodeAt(pos);
	if (node) closeHistory(tr).insert(pos + node.nodeSize, node);
}

/** 그 블록만 담고 있는 바깥 블록까지 포함한 자리. 빈 목록이나 빈 인용을 남기지 않는다. 맞춤 블록은 비어도 남긴다. */
function withEmptied(doc: ProseMirrorNode, pos: number): number {
	let $at = doc.resolve(pos);
	while ($at.depth > 0 && $at.parent.childCount === 1 && !isCustom($at.parent)) $at = doc.resolve($at.before());
	return $at.pos;
}

/** `pos`의 블록을 지운다. 본문이 비면 빈 문단을 남긴다. */
export function deleteBlock(tr: Transaction, pos: number): void {
	removeBlock(tr, withEmptied(tr.doc, pos));
}

/** 옮겨 놓을 자리: `pos`에 있는 블록의 앞이나 뒤. */
export interface BlockPlace {
	pos: number;
	place: "before" | "after";
}

/** `$at` 자리의 블록 앞뒤에 `node`를 넣고, 넣은 자리를 돌려준다. 목록에 들어갈 수 없는 블록은 목록을 가르고 들어간다. */
function insertBeside(tr: Transaction, { pos, place }: BlockPlace, node: ProseMirrorNode, home: ProseMirrorNode) {
	const $at = tr.doc.resolve(pos);
	const { parent } = $at;
	const index = $at.index() + (place === "after" ? 1 : 0);
	const at = place === "after" ? pos + (tr.doc.nodeAt(pos)?.nodeSize ?? 0) : pos;
	if (parent.canReplaceWith(index, index, node.type)) {
		tr.insert(at, node);
		return at;
	}
	if (isItem(node)) {
		// 다른 종류의 목록에서는 그 목록의 항목이 되고, 목록 밖에서는 제 종류의 목록에 담긴다.
		const item = parent.type.contentMatch.defaultType;
		const { blockId } = node.attrs;
		tr.insert(at, isList(parent) && item ? item.create({ blockId }, node.content) : home.type.create(null, node));
		return at;
	}
	const cut = cutList(parent, index, 0, [node]);
	tr.replaceWith($at.before(), $at.after(), cut.nodes);
	return $at.before() + cut.offset;
}

/** `pos`의 블록을 끌어 놓은 자리로 옮긴다. 제자리면 아무것도 하지 않는다. */
export function moveBlockTo(tr: Transaction, pos: number, to: BlockPlace): void {
	const node = tr.doc.nodeAt(pos);
	if (!node) return;
	const $pos = tr.doc.resolve(pos);
	const beside = to.place === "before" ? to.pos : to.pos + (tr.doc.nodeAt(to.pos)?.nodeSize ?? 0);
	const from = withEmptied(tr.doc, pos);
	const gone = from + (tr.doc.nodeAt(from)?.nodeSize ?? 0);
	if ((beside >= pos && beside <= pos + node.nodeSize) || (to.pos >= from && to.pos < gone)) return;
	closeHistory(tr).delete(from, gone);
	selectBlock(tr, insertBeside(tr, { ...to, pos: tr.mapping.map(to.pos) }, node, $pos.parent));
}

/** 핸들의 `+`: 빈 문단이면 그 줄에, 아니면 아래에 새 줄을 만들어 커서를 둔다. 목록 항목 아래에는 새 항목이 생긴다. */
export function addBelow(tr: Transaction, pos: number): void {
	const node = tr.doc.nodeAt(pos);
	const paragraph = tr.doc.type.schema.nodes.paragraph;
	if (!node || !paragraph) return;
	const line = isItem(node) && node.childCount === 1 ? node.child(0) : node;
	if (line.type === paragraph && line.content.size === 0) {
		selectBlock(tr, pos);
		return;
	}
	const below = pos + node.nodeSize;
	closeHistory(tr).insert(below, isItem(node) ? node.type.create(null, paragraph.create()) : paragraph.create());
	selectBlock(tr, below);
	tr.scrollIntoView();
}
