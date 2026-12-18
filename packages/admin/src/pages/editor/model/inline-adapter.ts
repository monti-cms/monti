import type { Block } from "../../../data/types.ts";
import { safeHref } from "./editor-model.ts";
import { extraAttrsOf, type TiptapMark, type TiptapNode } from "./tiptap-json.ts";

/** Monti 인라인 노드 하나. */
export type InlineNode = NonNullable<Block["content"]>[number];
/** 저장된 마크 하나. */
export type RawMark = NonNullable<Extract<InlineNode, { type: "text" }>["marks"]>[number];

const SIMPLE_MARKS = new Set(["bold", "italic", "underline", "strike", "code", "sup", "sub"]);

/** Monti 마크를 TipTap 마크로 바꾼다. 모르는 마크나 추가 속성이 있는 링크는 `montiRawMark`에 원형 보존한다. */
function montiMarkToTiptap(mark: RawMark): TiptapMark {
	if (SIMPLE_MARKS.has(mark.type) && Object.keys(mark).length === 1) return { type: mark.type };
	if (mark.type === "link" && !extraAttrsOf(mark, ["type", "href"])) {
		const href = safeHref(mark.href);
		if (href !== null) return { type: "link", attrs: { href } };
	}
	return { type: "montiRawMark", attrs: { raw: structuredClone(mark) } };
}

/**
 * 저장해도 되는 원형 보존 마크. 링크 주소는 앞뒤 공백을 빼고, 마크가 아니거나 위험한 주소의 링크면 `null`이다.
 * 주소가 없는 링크(사이트가 다시 정의한 링크)는 그대로 둔다. core도 `href`를 선택 값으로 둔다.
 */
export function safeRawMark(raw: unknown): RawMark | null {
	if (!raw || typeof raw !== "object") return null;
	const mark = structuredClone(raw) as RawMark;
	if (typeof mark.type !== "string" || mark.type === "") return null;
	if (mark.type !== "link" || mark.href === undefined) return mark;
	const href = safeHref(mark.href);
	return href === null ? null : { ...mark, href };
}

/** TipTap 마크를 Monti 마크로 바꾼다. 링크(원형 보존 포함)는 안전한 주소만 통과시킨다. */
function tiptapMarkToMonti(mark: TiptapMark): RawMark | null {
	if (mark.type === "montiRawMark") return safeRawMark(mark.attrs?.raw);
	if (SIMPLE_MARKS.has(mark.type)) return { type: mark.type };
	if (mark.type === "link") {
		const href = safeHref(mark.attrs?.href);
		return href === null ? null : { type: "link", href };
	}
	return null;
}

/** Monti 인라인 노드 배열을 TipTap 인라인 노드 배열로 바꾼다. */
export function inlinesToTiptap(inlines: readonly InlineNode[] | undefined): TiptapNode[] | undefined {
	if (!inlines || inlines.length === 0) return undefined;
	const nodes: TiptapNode[] = [];
	for (const inline of inlines) {
		if (inline.type === "hardBreak") nodes.push({ type: "hardBreak" });
		else if (inline.type === "footnoteRef") nodes.push({ type: "montiFootnoteRef", attrs: { id: inline.id } });
		else if (inline.text !== "") {
			const marks = inline.marks?.length ? inline.marks.map(montiMarkToTiptap) : undefined;
			nodes.push(marks ? { type: "text", text: inline.text, marks } : { type: "text", text: inline.text });
		}
	}
	return nodes.length > 0 ? nodes : undefined;
}

/** TipTap 인라인 노드 배열을 Monti 인라인 노드 배열로 바꾼다. */
export function tiptapToInlines(nodes: readonly TiptapNode[] | undefined): InlineNode[] {
	if (!nodes || nodes.length === 0) return [];
	const out: InlineNode[] = [];
	for (const node of nodes) {
		if (node.type === "hardBreak") out.push({ type: "hardBreak" });
		else if (node.type === "montiFootnoteRef" && typeof node.attrs?.id === "string") {
			out.push({ type: "footnoteRef", id: node.attrs.id });
		} else if (node.type === "text" && typeof node.text === "string") {
			const marks = (node.marks ?? []).map(tiptapMarkToMonti).filter((m): m is RawMark => m !== null);
			out.push(marks.length > 0 ? { type: "text", text: node.text, marks } : { type: "text", text: node.text });
		}
	}
	return out;
}
