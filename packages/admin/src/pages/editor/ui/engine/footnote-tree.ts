import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import type { Block } from "../../../../data/types.ts";
import {
	assignFootnoteNumbers,
	type FootnoteNumbers,
	footnoteRefIds,
	sortByFootnoteNumber,
} from "../../model/footnotes.ts";
import { blockIdsIn, newBlockId } from "./block-id.ts";

/** 편집 중인 문서의 각주와 참조. 자리는 모두 노드 바로 앞이다. */
export interface FootnoteTree {
	/** 읽는 순서의 참조. 원형 보존 블록 안의 참조는 고칠 수 없으므로 자리가 없다. */
	refs: readonly { id: string; pos: number | null }[];
	notes: readonly { id: string; pos: number; node: ProseMirrorNode }[];
	section: { pos: number; node: ProseMirrorNode } | null;
	numbers: FootnoteNumbers;
}

function readTree(doc: ProseMirrorNode): FootnoteTree {
	const refs: { id: string; pos: number | null }[] = [];
	const notes: { id: string; pos: number; node: ProseMirrorNode }[] = [];
	let section: FootnoteTree["section"] = null;
	doc.descendants((node, pos) => {
		if (node.type.name === "footnoteSection") {
			section = { pos, node };
			node.forEach((note, offset) => {
				notes.push({ id: String(note.attrs.blockId ?? ""), pos: pos + 1 + offset, node: note });
			});
			return false;
		}
		if (node.type.name === "montiFootnoteRef") refs.push({ id: String(node.attrs.id), pos });
		if (node.type.name === "montiRawBlock" && node.attrs.raw) {
			refs.push(...footnoteRefIds([node.attrs.raw as Block]).map((id) => ({ id, pos: null })));
		}
		return true;
	});
	const numbers = assignFootnoteNumbers(
		refs.map((ref) => ref.id),
		notes.map((note) => note.id),
	);
	return { refs, notes, section, numbers };
}

const trees = new WeakMap<ProseMirrorNode, FootnoteTree>();

/** 문서의 각주. 같은 문서는 한 번만 읽는다. */
export function footnoteTree(doc: ProseMirrorNode): FootnoteTree {
	const known = trees.get(doc);
	if (known) return known;
	const tree = readTree(doc);
	trees.set(doc, tree);
	return tree;
}

/** 지금 고른 자리에 각주 표시를 넣을 수 있는지. 각주 본문과 코드 블록에는 넣지 못한다. */
export function canInsertFootnote(state: EditorState): boolean {
	const { $to } = state.selection;
	const type = state.schema.nodes.montiFootnoteRef;
	const index = $to.index();
	return type !== undefined && $to.parent.inlineContent && $to.parent.canReplaceWith(index, index, type);
}

/** 고른 글 바로 뒤에 각주 표시를 넣고, 번호 자리에 맞춰 아래에 빈 각주를 만들어 커서를 옮긴다. */
export function insertFootnote(tr: Transaction): void {
	const { montiFootnoteRef, footnote, footnoteSection } = tr.doc.type.schema.nodes;
	if (!montiFootnoteRef || !footnote || !footnoteSection) return;
	const id = newBlockId(blockIdsIn(tr.doc));
	closeHistory(tr).insert(tr.selection.to, montiFootnoteRef.create({ id }));
	const note = footnote.create({ blockId: id });
	const { refs, notes, section } = footnoteTree(tr.doc);
	let at = tr.doc.content.size;
	if (section) {
		const { numbers } = assignFootnoteNumbers(
			refs.map((ref) => ref.id),
			[...notes.map((each) => each.id), id],
		);
		const mine = numbers.get(id) ?? Number.POSITIVE_INFINITY;
		const next = notes.find((each) => (numbers.get(each.id) ?? Number.POSITIVE_INFINITY) > mine);
		at = next?.pos ?? section.pos + section.node.nodeSize - 1;
		tr.insert(at, note);
	} else {
		tr.insert(at, footnoteSection.create(null, note));
		at += 1;
	}
	tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView();
}

/** 지웠던 각주들을 아래 각주 자리에 되살린다. 번호순은 `sortFootnotes`가 맞춘다. */
export function restoreFootnotes(tr: Transaction, notes: readonly ProseMirrorNode[]): void {
	const { footnoteSection } = tr.doc.type.schema.nodes;
	if (!footnoteSection || notes.length === 0) return;
	const { section } = footnoteTree(tr.doc);
	if (section) tr.insert(section.pos + section.node.nodeSize - 1, notes);
	else tr.insert(tr.doc.content.size, footnoteSection.create(null, notes));
}

/** `ids`의 각주와 그것을 가리키는 본문 표시를 모두 지운다. 남는 각주가 없으면 각주 자리도 없앤다. */
export function removeFootnotes(tr: Transaction, ids: ReadonlySet<string>): void {
	const { refs, notes, section } = footnoteTree(tr.doc);
	const gone = notes
		.filter((note) => ids.has(note.id))
		.map(({ pos, node }) => ({ from: pos, to: pos + node.nodeSize }));
	const emptied = section && gone.length === notes.length;
	const spans = [
		...refs.flatMap(({ id, pos }) => (pos !== null && ids.has(id) ? [{ from: pos, to: pos + 1 }] : [])),
		...(emptied ? [{ from: section.pos, to: section.pos + section.node.nodeSize }] : gone),
	];
	for (const { from, to } of spans.toSorted((a, b) => b.from - a.from)) tr.delete(from, to);
}

/** 아래 각주를 번호순으로 다시 세운다. 이미 그 순서면 건드리지 않는다. */
export function sortFootnotes(tr: Transaction): void {
	const { notes, section, numbers } = footnoteTree(tr.doc);
	const sorted = sortByFootnoteNumber(notes, (note) => note.id, numbers);
	if (!section || sorted.every((note, index) => note === notes[index])) return;
	tr.replaceWith(
		section.pos + 1,
		section.pos + section.node.nodeSize - 1,
		sorted.map((note) => note.node),
	);
}
