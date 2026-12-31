import { closeHistory } from "@tiptap/pm/history";
import type { Mark, MarkType, Node as ProseMirrorNode, Schema } from "@tiptap/pm/model";
import type { EditorState, Selection, Transaction } from "@tiptap/pm/state";
import { safeHref } from "../../model/editor-model.ts";
import { customMarkName, customMarkOf, FORMAT_MARKS } from "../../model/mark-registry.ts";
import { extraAttrsOf } from "../../model/tiptap-json.ts";

/** 켜고 끄는 글자 서식. 링크는 서식이 아니라서 `서식 지우기`에 걸리지 않는다. */
export type FormatMark = (typeof FORMAT_MARKS)[number];

/** `서식 지우기`가 지우는 마크: 켜고 끄는 서식과 사이트의 맞춤 마크. */
const clearable = (schema: Schema): MarkType[] =>
	Object.values(schema.marks).filter(
		({ name }) => (FORMAT_MARKS as readonly string[]).includes(name) || customMarkOf(name) !== null,
	);

/** 고른 글자에 지울 서식이 있는지. */
export function hasFormat({ doc, schema, selection }: EditorState): boolean {
	return selection.ranges.some(({ $from, $to }) =>
		clearable(schema).some((type) => doc.rangeHasMark($from.pos, $to.pos, type)),
	);
}

/** 고른 글자의 서식을 모두 지운다. */
export function clearFormat(tr: Transaction): void {
	closeHistory(tr);
	for (const { $from, $to } of tr.selection.ranges) {
		for (const type of clearable(tr.doc.type.schema)) tr.removeMark($from.pos, $to.pos, type);
	}
}

type Attrs = Record<string, unknown>;

/** 본문에서 이어진 글자의 자리. */
export interface TextRange {
	from: number;
	to: number;
}

/** 고른 글자의 자리들. */
export const selectedRanges = ({ ranges }: Selection): TextRange[] =>
	ranges.map(({ $from, $to }) => ({ from: $from.pos, to: $to.pos }));

/** `ranges`에서 맞춤 마크 `type`을 걸 수 있는 글자 조각마다 `visit`을 부른다. 코드 블록처럼 마크를 걸 수 없는 곳의 글자는 건너뛴다. */
function eachText(
	doc: ProseMirrorNode,
	ranges: readonly TextRange[],
	type: string,
	visit: (node: ProseMirrorNode, range: TextRange) => void,
): void {
	const mark = doc.type.schema.marks[customMarkName(type)];
	if (!mark) return;
	for (const { from, to } of ranges) {
		doc.nodesBetween(from, to, (node, pos, parent) => {
			if (node.isText && parent?.type.allowsMarkType(mark))
				visit(node, { from: Math.max(from, pos), to: Math.min(to, pos + node.nodeSize) });
		});
	}
}

const customMarkIn = (node: ProseMirrorNode | null | undefined, type: string): Mark | null =>
	node?.marks.find((each) => each.type.name === customMarkName(type)) ?? null;

/** 글자에 걸린 맞춤 마크 `type`의 속성. 걸리지 않았으면 `null`이다. */
const customAttrsOf = (node: ProseMirrorNode, type: string): Attrs | null => {
	const mark = customMarkIn(node, type);
	return mark ? (mark.attrs.attrs ?? {}) : null;
};

/** 글자들의 맞춤 마크. `active`는 글자에 빠짐없이 걸렸는지, `attrs`는 그중 첫 속성이다. */
export function customMarkOn(
	doc: ProseMirrorNode,
	ranges: readonly TextRange[],
	type: string,
): { active: boolean; attrs: Attrs | null } {
	const found: (Attrs | null)[] = [];
	eachText(doc, ranges, type, (node) => found.push(customAttrsOf(node, type)));
	return { active: found.length > 0 && !found.includes(null), attrs: found.find((attrs) => attrs !== null) ?? null };
}

/** 글자 조각 하나에 `patch`를 합친 속성. 이미 걸린 마크의 다른 속성은 남고, `undefined`면 그 속성이 빠진다. */
const mergedAttrs = (node: ProseMirrorNode, type: string, patch: Readonly<Attrs>): Attrs | null =>
	extraAttrsOf({ ...customAttrsOf(node, type), ...patch }, []);

/** `applyCustomMark`가 글자 조각마다 걸 속성들. 걸기 전에 모두 검사할 때 쓴다. */
export function customMarkResults(
	doc: ProseMirrorNode,
	ranges: readonly TextRange[],
	type: string,
	patch: Readonly<Attrs>,
): readonly Attrs[] {
	const results: Attrs[] = [];
	eachText(doc, ranges, type, (node) => results.push(mergedAttrs(node, type, patch) ?? {}));
	return results;
}

/** 글자들에 맞춤 마크를 건다. 이미 걸린 글자는 `patch`만 바꾼다. */
export function applyCustomMark(
	tr: Transaction,
	ranges: readonly TextRange[],
	type: string,
	patch: Readonly<Attrs>,
): void {
	const mark = tr.doc.type.schema.marks[customMarkName(type)];
	if (!mark) return;
	closeHistory(tr);
	eachText(tr.doc, ranges, type, (node, { from, to }) => {
		tr.addMark(from, to, mark.create({ attrs: mergedAttrs(node, type, patch) }));
	});
}

/** 이미 걸린 맞춤 마크에서 `patch`의 속성만 비운다. 비운 속성이 `isGone`이면 그 글자에서 마크를 뺀다. 걸리지 않은 글자는 그대로 둔다. */
export function clearCustomMark(
	tr: Transaction,
	ranges: readonly TextRange[],
	type: string,
	patch: Readonly<Attrs>,
	isGone: (attrs: Attrs) => boolean,
): void {
	closeHistory(tr);
	eachText(tr.doc, ranges, type, (node, { from, to }) => {
		const mark = customMarkIn(node, type);
		if (!mark) return;
		const attrs = mergedAttrs(node, type, patch);
		if (isGone(attrs ?? {})) tr.removeMark(from, to, mark);
		else tr.addMark(from, to, mark.type.create({ attrs }));
	});
}

export function removeCustomMark(tr: Transaction, ranges: readonly TextRange[], type: string): void {
	const mark = tr.doc.type.schema.marks[customMarkName(type)];
	closeHistory(tr);
	for (const { from, to } of ranges) tr.removeMark(from, to, mark);
}

/** `pos`의 글자(뒤 글자가 먼저다)에서 `read`가 읽은 값과, 같은 값이 이어지는 자리. */
function spanAround<T>(
	doc: ProseMirrorNode,
	pos: number,
	read: (node: ProseMirrorNode | null) => T | null,
	same: (one: T, other: T) => boolean,
): (TextRange & { value: T }) | null {
	if (pos > doc.content.size) return null;
	const { parent, parentOffset } = doc.resolve(pos);
	const after = parent.childAfter(parentOffset);
	const { node, index, offset } = read(after.node) === null ? parent.childBefore(parentOffset) : after;
	const value = read(node);
	if (!node || value === null) return null;
	const isSame = (at: number) => {
		const other = read(parent.child(at));
		return other !== null && same(value, other);
	};
	let from = pos - parentOffset + offset;
	let to = from + node.nodeSize;
	for (let i = index - 1; i >= 0 && isSame(i); i--) from -= parent.child(i).nodeSize;
	for (let i = index + 1; i < parent.childCount && isSame(i); i++) to += parent.child(i).nodeSize;
	return { from, to, value };
}

/** `pos`의 글자에 걸린 맞춤 마크 `type`의 자리. 속성까지 같은 마크가 이어지는 데까지가 하나다. */
export function markAround({ doc }: EditorState, pos: number, type: string): TextRange | null {
	return markSpan(doc, pos, customMarkName(type));
}

/** `pos`의 글자에 걸린 편집 마크 `name`의 자리. */
export function markSpan(doc: ProseMirrorNode, pos: number, name: string): TextRange | null {
	const span = spanAround(
		doc,
		pos,
		(node) => node?.marks.find((each) => each.type.name === name) ?? null,
		(one, other) => one.eq(other),
	);
	return span && { from: span.from, to: span.to };
}

/** `pos`의 글자에 걸린 맞춤 마크 가운데 `accepts`가 받는 것의 `type`. 여럿이 겹치면 가장 짧게 걸린 것이다. */
export function markAt(state: EditorState, pos: number, accepts: (type: string) => boolean): string | null {
	const { parent, parentOffset } = state.doc.resolve(pos);
	const near = [parent.childAfter(parentOffset).node, parent.childBefore(parentOffset).node];
	const types = new Set(near.flatMap((node) => node?.marks.map((mark) => customMarkOf(mark.type.name)) ?? []));
	const found = [...types].flatMap((type) => {
		const range = type !== null && accepts(type) ? markAround(state, pos, type) : null;
		return range && type !== null ? { type, length: range.to - range.from } : [];
	});
	return found.sort((one, other) => one.length - other.length)[0]?.type ?? null;
}

/** 본문의 링크 하나. */
export interface LinkRange extends TextRange {
	href: string;
}

/** 추가 속성(`title` 등)이 있어 원형 그대로 쥔 링크. */
const isRawLink = ({ type, attrs }: Mark): boolean => type.name === "montiRawMark" && attrs.raw?.type === "link";

const isLink = (mark: Mark): boolean => mark.type.name === "link" || isRawLink(mark);

/** 글자에 걸린 링크의 주소. 열어도 되는 주소만 돌려준다. */
function hrefOf(node: ProseMirrorNode | null | undefined): string | null {
	const mark = node?.marks.find(isLink);
	return mark ? safeHref(isRawLink(mark) ? mark.attrs.raw.href : mark.attrs.href) : null;
}

/** `pos`의 글자에 걸린 링크. 같은 주소가 이어지는 데까지가 하나다. */
export function linkAround({ doc }: EditorState, pos: number): LinkRange | null {
	const span = spanAround(doc, pos, hrefOf, (one, other) => one === other);
	return span && { from: span.from, to: span.to, href: span.value };
}

/** `from`~`to` 글자의 링크를 `href`로 바꾼다. `null`이면 글자만 남긴다. 링크에 있던 추가 속성은 주소를 바꿔도 남는다. */
export function linkText(tr: Transaction, { from, to }: TextRange, href: string | null): void {
	const { link } = tr.doc.type.schema.marks;
	if (!link) return;
	const { doc } = tr;
	closeHistory(tr).setMeta("preventAutolink", true);
	doc.nodesBetween(from, to, (node, pos) => {
		if (!node.isInline) return;
		const start = Math.max(from, pos);
		const end = Math.min(to, pos + node.nodeSize);
		const raw = node.marks.find(isRawLink);
		for (const mark of node.marks.filter(isLink)) tr.removeMark(start, end, mark);
		if (href !== null) {
			tr.addMark(start, end, raw ? raw.type.create({ raw: { ...raw.attrs.raw, href } }) : link.create({ href }));
		}
	});
}

/** 고른 글자의 링크. `linked`는 고른 글자가 빠짐없이 링크인지, `href`는 그중 첫 주소다. */
export function selectedLink({ doc, selection }: EditorState): { linked: boolean; href: string } {
	const hrefs: (string | null)[] = [];
	for (const { $from, $to } of selection.ranges) {
		doc.nodesBetween($from.pos, $to.pos, (node) => {
			if (node.isText) hrefs.push(hrefOf(node));
		});
	}
	return { linked: hrefs.length > 0 && !hrefs.includes(null), href: hrefs.find((href) => href !== null) ?? "" };
}

/** 고른 글자의 링크를 바꾸거나(`null`이면) 뺀다. 링크의 일부만 골랐으면 그 링크 전체를 고친다. */
export function linkSelected(state: EditorState, tr: Transaction, href: string | null): void {
	for (const { $from, $to } of state.selection.ranges) {
		const link = linkAround(state, $from.pos);
		const inside = link && link.from <= $from.pos && link.to >= $to.pos;
		linkText(tr, inside ? link : { from: $from.pos, to: $to.pos }, href);
	}
}
