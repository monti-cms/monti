import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import type { AtomicBodyEdit, BodyRange, EditorBodySession } from "../../../../shared/lib/editor-body.ts";
import { customMarkName, fitsDefinition, isProseMark, type MarkRegistry } from "../../model/mark-registry.ts";
import { changeCodeAttrs, isPlainObject, isPlainPatch } from "./code-child.ts";
import { type CodeSpot, rewriteCode, SKIP_CODE_TRACK, writeCodeAttrs } from "./code-rewrite.ts";
import { applyCustomMark, customMarkResults, removeCustomMark } from "./mark-edits.ts";

// 코드 블록 여러 개와 글자의 마크를 한 번에 고치는 일(`EditorBodySession.applyEdit`)과, 본문에서 그 자리를 찾는 일.

type Mark = NonNullable<AtomicBodyEdit["mark"]>;
type CodeEdit = NonNullable<AtomicBodyEdit["codeBlocks"]>[number];

/** `from`~`to`가 코드 블록에 닿는지. */
function touchesCode(doc: ProseMirrorNode, { from, to }: BodyRange): boolean {
	let touches = false;
	doc.nodesBetween(from, to, (node) => {
		if (node.type.name === "codeBlock") touches = true;
		return !touches;
	});
	return touches;
}

/** 고른 것이 코드 블록에 닿지 않고 빈칸만은 아닌 글자면 그 자리. */
export function selectedProse({ doc, selection }: EditorState): BodyRange | null {
	const { from, to } = selection;
	if (!(selection instanceof TextSelection) || doc.textBetween(from, to, " ").trim() === "") return null;
	return touchesCode(doc, selection) ? null : { from, to };
}

/** 맞춤 마크 `type`이 걸린 자리들. 속성까지 같은 마크가 이어진 데까지가 하나다. */
export function markRanges(doc: ProseMirrorNode, type: string): ReturnType<EditorBodySession["marksOf"]> {
	const found: (BodyRange & { attrs: Record<string, unknown> })[] = [];
	let last: ProseMirrorNode["marks"][number] | null = null;
	doc.descendants((node, pos) => {
		const mark = node.marks.find((each) => each.type.name === customMarkName(type));
		if (!mark) return;
		const before = found.at(-1);
		if (before?.to === pos && last?.eq(mark)) before.to = pos + node.nodeSize;
		else found.push({ from: pos, to: pos + node.nodeSize, attrs: mark.attrs.attrs ?? {} });
		last = mark;
	});
	return found;
}

/** 본문에 하나뿐인 코드 블록 `id`. */
function codeBlockOf(doc: ProseMirrorNode, id: string): CodeSpot | null {
	const found: CodeSpot[] = [];
	doc.descendants((node, pos) => {
		if (node.type.name === "codeBlock" && node.attrs.blockId === id) found.push({ pos, node });
	});
	return found.length === 1 ? (found[0] ?? null) : null;
}

const isRange = (doc: ProseMirrorNode, { from, to }: BodyRange): boolean =>
	Number.isInteger(from) && Number.isInteger(to) && from >= 0 && from < to && to <= doc.content.size;

/** 글자에 마크를 걸거나 뺀다. 걸 수 없으면 `false`다. */
function writeMark(tr: Transaction, mark: Mark, marks: MarkRegistry): boolean {
	if (!isPlainObject(mark) || !isRange(tr.doc, mark) || touchesCode(tr.doc, mark)) return false;
	const { type, attrs, from, to } = mark;
	const definition = marks.get(type);
	if (!definition || !isProseMark(definition) || (attrs !== null && !isPlainPatch(attrs))) return false;
	const results = customMarkResults(tr.doc, [{ from, to }], type, attrs ?? {});
	if (results.length === 0) return false;
	if (attrs === null) removeCustomMark(tr, [{ from, to }], type);
	else if (!results.every((each) => fitsDefinition(marks, { ...each, type }))) return false;
	else applyCustomMark(tr, [{ from, to }], type, attrs);
	return true;
}

/** 코드 블록 하나를 고친다. 글을 갈지 않으면 지금 글을 그대로 둔다. */
function writeCode(tr: Transaction, { id, attrs, content }: CodeEdit, marks: MarkRegistry): boolean {
	const spot = codeBlockOf(tr.doc, id);
	if (!spot) return false;
	if (content !== undefined) {
		tr.setMeta(SKIP_CODE_TRACK, true);
		return rewriteCode(tr, spot, { content, attrs }, marks);
	}
	const next = changeCodeAttrs(spot.node.attrs, attrs);
	if (next) writeCodeAttrs(tr, spot.pos, next);
	return next !== null;
}

function isEdits(value: unknown): value is readonly CodeEdit[] {
	if (!Array.isArray(value)) return false;
	const ids = new Set<string>();
	for (let index = 0; index < value.length; index += 1) {
		if (!(index in value)) return false;
		const each = value[index];
		if (!isPlainObject(each) || typeof each.id !== "string" || ids.has(each.id)) return false;
		ids.add(each.id);
	}
	return true;
}

/**
 * `edit`을 담은 트랜잭션. 하나라도 할 수 없으면 `null`이다. 마크를 먼저 걸고, 코드 블록은 앞의 것이 길이를 바꿔도 맞게 하나씩 다시 찾아
 * 고친다. 앞서 친 글자와 되돌리기가 섞이지 않는다.
 */
export function bodyEdit(state: EditorState, marks: MarkRegistry, edit: AtomicBodyEdit): Transaction | null {
	if (!isPlainObject(edit)) return null;
	const { codeBlocks = [], mark }: AtomicBodyEdit = edit;
	if (!isEdits(codeBlocks) || (codeBlocks.length === 0 && mark === undefined)) return null;
	const tr = closeHistory(state.tr);
	if (mark !== undefined && !writeMark(tr, mark, marks)) return null;
	for (const each of codeBlocks) {
		if (!writeCode(tr, each, marks)) return null;
	}
	return tr;
}
