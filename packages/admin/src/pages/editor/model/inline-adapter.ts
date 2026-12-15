import type { Block } from "../../../data/types.ts";
import { isSafeHref } from "./editor-model.ts";
import { extraAttrsOf, type TiptapMark, type TiptapNode } from "./tiptap-json.ts";

/** Monti 인라인 노드 하나. */
export type InlineNode = NonNullable<Block["content"]>[number];
type MontiMark = NonNullable<Extract<InlineNode, { type: "text" }>["marks"]>[number];

const SIMPLE_MARKS = new Set(["bold", "italic", "underline", "strike", "code", "sup", "sub"]);

/** Monti 마크를 TipTap 마크로 바꾼다. 모르는 마크나 추가 속성이 있는 링크는 `montiRawMark`에 원형 보존한다. */
function montiMarkToTiptap(mark: MontiMark): TiptapMark {
	if (SIMPLE_MARKS.has(mark.type) && Object.keys(mark).length === 1) return { type: mark.type };
	if (mark.type === "link") {
		const extra = extraAttrsOf(mark, ["type", "href"]);
		if (!extra && typeof mark.href === "string" && isSafeHref(mark.href)) {
			return { type: "link", attrs: { href: mark.href } };
		}
	}
	return { type: "montiRawMark", attrs: { raw: structuredClone(mark) } };
}

/** 원형 보존 마크가 유효하고 위험한 링크를 품지 않았는지 검증한다. */
export function isSafeRawMark(raw: unknown): raw is MontiMark {
	if (!raw || typeof raw !== "object") return false;
	const rec = raw as Record<string, unknown>;
	if (typeof rec.type !== "string" || rec.type === "") return false;
	if (rec.type === "link") return typeof rec.href === "string" && isSafeHref(rec.href);
	return true;
}

/** TipTap 마크를 Monti 마크로 바꾼다. 링크(원형 보존 포함)는 안전한 주소만 통과시킨다. */
function tiptapMarkToMonti(mark: TiptapMark): MontiMark | null {
	if (mark.type === "montiRawMark") {
		return isSafeRawMark(mark.attrs?.raw) ? structuredClone(mark.attrs.raw) : null;
	}
	if (SIMPLE_MARKS.has(mark.type)) return { type: mark.type };
	if (mark.type === "link") {
		const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
		return isSafeHref(href) ? { type: "link", href } : null;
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
			const marks = (node.marks ?? []).map(tiptapMarkToMonti).filter((m): m is MontiMark => m !== null);
			out.push(marks.length > 0 ? { type: "text", text: node.text, marks } : { type: "text", text: node.text });
		}
	}
	return out;
}
