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

/** 맞춤 마크 `type`을 걸 수 있는 글자 조각마다 `visit`을 부른다. 코드 블록처럼 마크를 걸 수 없는 곳의 글자는 건너뛴다. */
function eachSelectedText(
	doc: ProseMirrorNode,
	{ ranges }: Selection,
	type: string,
	visit: (node: ProseMirrorNode, from: number, to: number) => void,
): void {
	const mark = doc.type.schema.marks[customMarkName(type)];
	if (!mark) return;
	for (const { $from, $to } of ranges) {
		doc.nodesBetween($from.pos, $to.pos, (node, pos, parent) => {
			if (node.isText && parent?.type.allowsMarkType(mark))
				visit(node, Math.max($from.pos, pos), Math.min($to.pos, pos + node.nodeSize));
		});
	}
}

/** 글자에 걸린 맞춤 마크 `type`의 속성. 걸리지 않았으면 `null`이다. */
const customAttrsOf = (node: ProseMirrorNode, type: string): Attrs | null => {
	const mark = node.marks.find((each) => each.type.name === customMarkName(type));
	return mark ? (mark.attrs.attrs ?? {}) : null;
};

/** 고른 글자의 맞춤 마크. `active`는 고른 글자에 빠짐없이 걸렸는지, `attrs`는 그중 첫 속성이다. */
export function selectedCustomMark(
	{ doc, selection }: EditorState,
	type: string,
): { active: boolean; attrs: Attrs | null } {
	const found: (Attrs | null)[] = [];
	eachSelectedText(doc, selection, type, (node) => found.push(customAttrsOf(node, type)));
	return { active: found.length > 0 && !found.includes(null), attrs: found.find((attrs) => attrs !== null) ?? null };
}

/** 글자 조각 하나에 `patch`를 합친 속성. 이미 걸린 마크의 다른 속성은 남고, `undefined`면 그 속성이 빠진다. */
const mergedAttrs = (node: ProseMirrorNode, type: string, patch: Readonly<Attrs>): Attrs | null =>
	extraAttrsOf({ ...customAttrsOf(node, type), ...patch }, []);

/** `applyCustomMark`가 고른 글자 조각마다 걸 속성들. 걸기 전에 모두 검사할 때 쓴다. */
export function customMarkResults(
	{ doc, selection }: EditorState,
	type: string,
	patch: Readonly<Attrs>,
): readonly Attrs[] {
	const results: Attrs[] = [];
	eachSelectedText(doc, selection, type, (node) => results.push(mergedAttrs(node, type, patch) ?? {}));
	return results;
}

/** 고른 글자에 맞춤 마크를 건다. 이미 걸린 글자는 `patch`만 바꾼다. */
export function applyCustomMark(tr: Transaction, type: string, patch: Readonly<Attrs>): void {
	const mark = tr.doc.type.schema.marks[customMarkName(type)];
	if (!mark) return;
	closeHistory(tr);
	eachSelectedText(tr.doc, tr.selection, type, (node, from, to) => {
		tr.addMark(from, to, mark.create({ attrs: mergedAttrs(node, type, patch) }));
	});
}

export function removeCustomMark(tr: Transaction, type: string): void {
	const mark = tr.doc.type.schema.marks[customMarkName(type)];
	closeHistory(tr);
	for (const { $from, $to } of tr.selection.ranges) tr.removeMark($from.pos, $to.pos, mark);
}

/** 본문의 링크 하나. */
export interface LinkRange {
	from: number;
	to: number;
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
	if (pos > doc.content.size) return null;
	const { parent, parentOffset } = doc.resolve(pos);
	const after = parent.childAfter(parentOffset);
	const { node, index, offset } = hrefOf(after.node) === null ? parent.childBefore(parentOffset) : after;
	const href = hrefOf(node);
	if (!node || href === null) return null;
	const start = pos - parentOffset;
	let from = start + offset;
	let to = from + node.nodeSize;
	for (let i = index - 1; i >= 0 && hrefOf(parent.child(i)) === href; i--) from -= parent.child(i).nodeSize;
	for (let i = index + 1; i < parent.childCount && hrefOf(parent.child(i)) === href; i++)
		to += parent.child(i).nodeSize;
	return { from, to, href };
}

/** `from`~`to` 글자의 링크를 `href`로 바꾼다. `null`이면 글자만 남긴다. 링크에 있던 추가 속성은 주소를 바꿔도 남는다. */
export function linkText(tr: Transaction, { from, to }: { from: number; to: number }, href: string | null): void {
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
