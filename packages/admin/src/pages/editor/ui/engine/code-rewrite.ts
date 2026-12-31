import { Fragment, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import type { CodeContent } from "../../../../shared/lib/editor-code-block.ts";
import { codeToTiptap, type RawMark } from "../../model/inline-adapter.ts";
import { codeMarkTypes, fitsDefinition, type MarkRegistry } from "../../model/mark-registry.ts";
import { changeCodeAttrs, isPlainObject, isPlainPatch } from "./code-child.ts";
import type { TextRange } from "./mark-edits.ts";

// 코드 블록의 글과 속성을 한 번에 바꾸는 일. 사이트의 `codeEditor`가 준 값은 저장할 수 있을 때만 적는다.

/** 글자의 변경을 알리지 않을 트랜잭션의 메타: 읽기 전용 본문을 다시 적을 때와 코드를 통째로 정리할 때. */
export const SKIP_CODE_TRACK = "montiCodeSkipTrack";

type Attrs = Readonly<Record<string, unknown>>;

/** 본문에 있는 코드 블록 하나. */
export interface CodeSpot {
	pos: number;
	node: ProseMirrorNode;
}

export function codeSpotOf({ doc }: Pick<EditorState, "doc">, pos: number | undefined): CodeSpot | null {
	const node = pos === undefined ? null : doc.nodeAt(pos);
	return pos !== undefined && node?.type.name === "codeBlock" ? { pos, node } : null;
}

/** 이 코드 블록 안에서 고른 글자의 본문 자리. 밖을 골랐거나 걸쳐 골랐으면 `null`이다. */
export function selectionIn({ selection }: Pick<EditorState, "selection">, { pos }: CodeSpot): TextRange | null {
	const { $from, $to } = selection;
	const isInside = selection instanceof TextSelection && $from.sameParent($to) && $from.depth > 0;
	return isInside && $from.before() === pos ? { from: $from.pos, to: $to.pos } : null;
}

const isSame = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

/** 코드 블록의 속성을 바꾼다. 달라지지 않는 것은 적지 않는다. */
export function writeCodeAttrs(tr: Transaction, pos: number, attrs: Attrs): void {
	const node = tr.doc.nodeAt(pos);
	for (const [name, value] of Object.entries(attrs)) {
		if (!isSame(node?.attrs[name] ?? null, value ?? null)) tr.setNodeAttribute(pos, name, value);
	}
}

/** 저장된 마크 하나가 코드 블록에 걸 수 있고 정의에도 맞는지. */
function isUsableMark(mark: RawMark, marks: MarkRegistry): boolean {
	const isKnown = typeof mark?.type === "string" && codeMarkTypes(marks).includes(mark.type);
	return isKnown && (marks.has(mark.type) ? isPlainPatch(mark) && fitsDefinition(marks, mark) : isBare(mark));
}

const isBare = (mark: RawMark): boolean => Object.keys(mark).length === 1;

/** 코드에 그대로 넣을 수 있는 글자들인지. */
const isCodeContent = (content: unknown, marks: MarkRegistry): content is Parameters<typeof codeToTiptap>[0] =>
	Array.isArray(content) &&
	content.every(
		(each) =>
			isPlainObject(each) &&
			each.type === "text" &&
			typeof each.text === "string" &&
			(each.marks === undefined ||
				(Array.isArray(each.marks) && each.marks.every((mark: RawMark) => isUsableMark(mark, marks)))),
	);

/** 줄이 빠진 새 코드에서 앞 코드의 `offset`에 해당하는 자리. 남은 줄은 그 줄 안의 자리를 지키고, 빠진 줄은 다음에 남은 줄의 맨 앞이 된다. */
export function carriedOffset(before: string, after: string, offset: number): number {
	const lines = after.split("\n");
	let index = 0;
	let [start, kept] = [0, 0];
	for (const line of before.split("\n")) {
		const isKept = line === lines[index] || (lines[index] !== "" && line.startsWith(lines[index] ?? "\n"));
		const column = offset - start;
		if (column <= line.length)
			return Math.min(after.length, kept + (isKept ? Math.min(column, (lines[index] ?? "").length) : 0));
		if (isKept) kept += (lines[index++] ?? "").length + 1;
		start += line.length + 1;
	}
	return after.length;
}

/** 코드 글을 `content`로 간다. 커서와 고른 자리는 같은 글자에 남는다. */
function replaceCode(tr: Transaction, { pos, node }: CodeSpot, content: Fragment, selected: TextRange | null): void {
	const start = pos + 1;
	tr.replaceWith(start, start + node.content.size, content);
	if (!selected) return;
	const after = content.textBetween(0, content.size);
	const carry = (at: number) => start + carriedOffset(node.textContent, after, at - start);
	tr.setSelection(TextSelection.create(tr.doc, carry(selected.from), carry(selected.to)));
}

/** `next`를 이 코드 블록에 적어 저장할 수 있는지. */
export const isWritable = ({ node }: CodeSpot, next: CodeContent, marks: MarkRegistry): boolean =>
	isPlainObject(next) && changeCodeAttrs(node.attrs, next.attrs) !== null && isCodeContent(next.content, marks);

/** 코드 글과 속성을 `next`로 바꾼다. 저장할 수 없는 값이면 아무것도 적지 않고 `false`다. */
export function rewriteCode(tr: Transaction, spot: CodeSpot, next: CodeContent, marks: MarkRegistry): boolean {
	if (!isPlainObject(next)) return false;
	const attrs = changeCodeAttrs(spot.node.attrs, next.attrs);
	if (!attrs || !isCodeContent(next.content, marks)) return false;
	const { schema } = tr.doc.type;
	const texts = (codeToTiptap(next.content, marks) ?? []).map((each) => schema.nodeFromJSON(each));
	replaceCode(tr, spot, Fragment.fromArray(texts), selectionIn(tr, spot));
	writeCodeAttrs(tr, spot.pos, attrs);
	return true;
}
