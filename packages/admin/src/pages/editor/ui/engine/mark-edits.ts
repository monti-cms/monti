import { closeHistory } from "@tiptap/pm/history";
import type { Mark, Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { safeHref } from "../../model/editor-model.ts";

/** 켜고 끄는 글자 서식. 링크는 서식이 아니라서 `서식 지우기`에 걸리지 않는다. */
export type FormatMark = "bold" | "italic" | "underline" | "strike" | "code" | "sup" | "sub";

const FORMATS: readonly FormatMark[] = ["bold", "italic", "underline", "strike", "code", "sup", "sub"];

/** 고른 글자에 지울 서식이 있는지. */
export function hasFormat({ doc, schema, selection }: EditorState): boolean {
	return selection.ranges.some(({ $from, $to }) =>
		FORMATS.some((name) => {
			const type = schema.marks[name];
			return type !== undefined && doc.rangeHasMark($from.pos, $to.pos, type);
		}),
	);
}

/** 고른 글자의 서식을 모두 지운다. */
export function clearFormat(tr: Transaction): void {
	closeHistory(tr);
	for (const { $from, $to } of tr.selection.ranges) {
		for (const name of FORMATS) tr.removeMark($from.pos, $to.pos, tr.doc.type.schema.marks[name]);
	}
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
