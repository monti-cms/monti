import { closeHistory } from "@tiptap/pm/history";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { getMarkRange } from "@tiptap/react";
import { isSafeUrl } from "../../model/editor-model.ts";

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

/** `pos`의 글자에 걸린 링크. 열어도 되는 주소만 돌려준다. */
export function linkAround({ doc, schema }: EditorState, pos: number): LinkRange | null {
	const type = schema.marks.link;
	if (!type || pos > doc.content.size) return null;
	const range = getMarkRange(doc.resolve(pos), type);
	if (!range) return null;
	const href: unknown = type.isInSet(doc.resolve(range.from + 1).marks())?.attrs.href;
	return typeof href === "string" && isSafeUrl(href) ? { ...range, href } : null;
}

/** `from`~`to` 글자의 링크를 `href`로 바꾼다. `null`이면 글자만 남긴다. */
export function linkText(tr: Transaction, { from, to }: { from: number; to: number }, href: string | null): void {
	const type = tr.doc.type.schema.marks.link;
	if (!type) return;
	closeHistory(tr).removeMark(from, to, type);
	if (href !== null) tr.addMark(from, to, type.create({ href }));
}
