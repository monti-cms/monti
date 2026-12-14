import type { Block, Doc } from "../../../data/types.ts";
import { isSafeHref } from "./editor-model.ts";

interface TiptapMark {
	type: string;
	attrs?: Record<string, unknown>;
}

interface TiptapNode {
	type: string;
	attrs?: Record<string, unknown>;
	text?: string;
	marks?: TiptapMark[];
	content?: TiptapNode[];
}

/** TipTap 문서 루트 JSON. */
export interface TiptapDoc {
	type: "doc";
	content: TiptapNode[];
}

type InlineNode = NonNullable<Block["content"]>[number];
type MontiMark = NonNullable<Extract<InlineNode, { type: "text" }>["marks"]>[number];

const SIMPLE_MARKS = new Set(["bold", "italic", "underline", "strike", "code", "sup", "sub"]);

/** 기존 트리 전체에서 이미 쓰이고 있는 블록 id를 먼저 예약한다(새 블록이 기존 id를 뺏지 못하게). */
function collectReservedIds(nodes: readonly TiptapNode[] | undefined, reserved: Set<string>): void {
	if (!nodes) return;
	for (const node of nodes) {
		const id = node.attrs?.blockId;
		if (typeof id === "string" && id !== "") reserved.add(id);
		if (node.type === "montiRawBlock" && node.attrs?.raw && typeof node.attrs.raw === "object") {
			collectRawIds(node.attrs.raw as Block, reserved);
		}
		collectReservedIds(node.content, reserved);
	}
}

/** 원형 보존 블록 트리 안의 id도 예약 집합에 모은다. */
function collectRawIds(block: Block, reserved: Set<string>): void {
	if (typeof block.id === "string" && block.id !== "") reserved.add(block.id);
	for (const child of block.children ?? []) collectRawIds(child, reserved);
}

/** 기존 id는 유지하고, 비었거나 중복된 블록에만 예약·발급 집합과 겹치지 않는 새 id를 준다. */
function allocateId(reserved: Set<string>, emitted: Set<string>, preferred: unknown): string {
	if (typeof preferred === "string" && preferred !== "" && !emitted.has(preferred)) {
		emitted.add(preferred);
		return preferred;
	}
	let index = emitted.size + 1;
	while (reserved.has(`b-${index}`) || emitted.has(`b-${index}`)) index += 1;
	const id = `b-${index}`;
	emitted.add(id);
	return id;
}

/** 지정 키를 제외한 나머지 `attrs`를 뽑는다. */
function extraAttrsOf(
	attrs: Record<string, unknown> | undefined,
	omit: readonly string[],
): Record<string, unknown> | null {
	if (!attrs) return null;
	const rest: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(attrs)) {
		if (!omit.includes(k) && v !== undefined) rest[k] = structuredClone(v);
	}
	return Object.keys(rest).length > 0 ? rest : null;
}

/** TipTap `extraAttrs`와 기본 속성을 합쳐 Monti `Block.attrs`로 만든다. */
function mergeExtraAttrs(base: Record<string, unknown>, extra: unknown): Record<string, unknown> | undefined {
	const merged: Record<string, unknown> =
		extra && typeof extra === "object"
			? { ...structuredClone(extra as Record<string, unknown>), ...base }
			: { ...base };
	return Object.keys(merged).length > 0 ? merged : undefined;
}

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
function inlinesToTiptap(inlines: readonly InlineNode[] | undefined): TiptapNode[] | undefined {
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
function tiptapToInlines(nodes: readonly TiptapNode[] | undefined): InlineNode[] {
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

/** 문단·제목·코드 블록을 TipTap 노드로 바꾼다. */
function textBlockToTiptap(block: Block): TiptapNode {
	if (block.type === "codeBlock") {
		const language = typeof block.attrs?.language === "string" ? block.attrs.language : null;
		const extraAttrs = extraAttrsOf(block.attrs, ["language"]);
		const text = (block.content ?? []).map((item) => (item.type === "text" ? item.text : "")).join("");
		const content = text === "" ? undefined : [{ type: "text", text }];
		const attrs = { blockId: block.id, language, ...(extraAttrs ? { extraAttrs } : {}) };
		return content ? { type: "codeBlock", attrs, content } : { type: "codeBlock", attrs };
	}
	const content = inlinesToTiptap(block.content);
	const extraAttrs = extraAttrsOf(block.attrs, block.type === "heading" ? ["level"] : []);
	const attrs =
		block.type === "heading"
			? { blockId: block.id, level: Number(block.attrs?.level ?? 2), ...(extraAttrs ? { extraAttrs } : {}) }
			: { blockId: block.id, ...(extraAttrs ? { extraAttrs } : {}) };
	return content ? { type: block.type, attrs, content } : { type: block.type, attrs };
}

/** 자식 블록을 담는 Monti 컨테이너 블록을 TipTap 컨테이너 노드로 바꾼다. */
function containerToTiptap(type: string, block: Block): TiptapNode {
	const extraAttrs = extraAttrsOf(block.attrs, []);
	const children = block.children?.length ? block.children.map(blockToTiptap) : [{ type: "paragraph" }];
	return { type, attrs: { blockId: block.id, ...(extraAttrs ? { extraAttrs } : {}) }, content: children };
}

/** Monti 블록 하나를 TipTap 노드로 바꾼다. 슬라이스 1 밖 블록은 `montiRawBlock`에 원형 그대로 보관한다. */
function blockToTiptap(block: Block): TiptapNode {
	switch (block.type) {
		case "paragraph":
		case "heading":
		case "codeBlock":
			return textBlockToTiptap(block);
		case "divider": {
			const extraAttrs = extraAttrsOf(block.attrs, []);
			return { type: "horizontalRule", attrs: { blockId: block.id, ...(extraAttrs ? { extraAttrs } : {}) } };
		}
		case "quote":
			return containerToTiptap("blockquote", block);
		case "bulletList":
		case "orderedList":
		case "listItem":
			return containerToTiptap(block.type, block);
		default:
			return { type: "montiRawBlock", attrs: { blockId: block.id, raw: structuredClone(block) } };
	}
}

/** 보존용 raw 블록 트리 안의 모든 id를 중복 없이 정규화한다. */
function normalizeRawBlock(block: Block, reserved: Set<string>, emitted: Set<string>): Block {
	const id = allocateId(reserved, emitted, block.id);
	const children = Array.isArray(block.children)
		? block.children.map((child) => normalizeRawBlock(child, reserved, emitted))
		: undefined;
	return children ? { ...structuredClone(block), id, children } : { ...structuredClone(block), id };
}

/** 코드 블록 TipTap 노드를 Monti `codeBlock`으로 바꾼다. */
function codeNodeToBlock(node: TiptapNode, id: string): Block {
	const language =
		typeof node.attrs?.language === "string" && node.attrs.language !== "" ? node.attrs.language : undefined;
	const attrs = mergeExtraAttrs(language === undefined ? {} : { language }, node.attrs?.extraAttrs);
	const text = (node.content ?? []).map((item) => item.text ?? "").join("");
	const content: InlineNode[] = text === "" ? [] : [{ type: "text", text }];
	return attrs === undefined ? { id, type: "codeBlock", content } : { id, type: "codeBlock", attrs, content };
}

/** 문단·제목·코드·구분선 TipTap 노드를 Monti 블록으로 바꾼다. */
function leafNodeToBlock(node: TiptapNode, id: string, extra: unknown): Block | null {
	if (node.type === "paragraph") {
		const attrs = mergeExtraAttrs({}, extra);
		return attrs
			? { id, type: "paragraph", attrs, content: tiptapToInlines(node.content) }
			: { id, type: "paragraph", content: tiptapToInlines(node.content) };
	}
	if (node.type === "heading") {
		const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 2)));
		return { id, type: "heading", attrs: mergeExtraAttrs({ level }, extra), content: tiptapToInlines(node.content) };
	}
	if (node.type === "codeBlock") return codeNodeToBlock(node, id);
	if (node.type === "horizontalRule") {
		const attrs = mergeExtraAttrs({}, extra);
		return attrs ? { id, type: "divider", attrs } : { id, type: "divider" };
	}
	return null;
}

/** TipTap 노드 하나를 Monti `Block`으로 바꾼다. */
function tiptapNodeToBlock(node: TiptapNode, reserved: Set<string>, emitted: Set<string>): Block | null {
	if (node.type === "montiRawBlock" && node.attrs?.raw && typeof node.attrs.raw === "object") {
		return normalizeRawBlock(node.attrs.raw as Block, reserved, emitted);
	}
	const id = allocateId(reserved, emitted, node.attrs?.blockId);
	const extra = node.attrs?.extraAttrs;
	if (node.type === "blockquote") return containerNodeToBlock("quote", id, extra, node.content, reserved, emitted);
	if (node.type === "bulletList" || node.type === "orderedList" || node.type === "listItem") {
		return containerNodeToBlock(node.type, id, extra, node.content, reserved, emitted);
	}
	return leafNodeToBlock(node, id, extra);
}

/** 컨테이너 TipTap 노드를 Monti 블록으로 바꾼다. */
function containerNodeToBlock(
	type: string,
	id: string,
	extra: unknown,
	children: readonly TiptapNode[] | undefined,
	reserved: Set<string>,
	emitted: Set<string>,
): Block {
	const attrs = mergeExtraAttrs({}, extra);
	const list = tiptapListToBlocks(children, reserved, emitted);
	return attrs ? { id, type, attrs, children: list } : { id, type, children: list };
}

/** TipTap 자식 노드 배열을 Monti 블록 배열로 바꾼다. */
function tiptapListToBlocks(
	nodes: readonly TiptapNode[] | undefined,
	reserved: Set<string>,
	emitted: Set<string>,
): Block[] {
	return (nodes ?? [])
		.map((child) => tiptapNodeToBlock(child, reserved, emitted))
		.filter((block): block is Block => block !== null);
}

/** Monti `Doc`을 TipTap JSON 문서로 바꾼다. */
export function docToTiptap(doc: Doc | undefined): TiptapDoc {
	const blocks = doc?.blocks ?? [];
	const content = blocks.length > 0 ? blocks.map(blockToTiptap) : [{ type: "paragraph" }];
	return { type: "doc", content };
}

/** TipTap JSON 문서를 유효한 Monti `Doc`으로 바꾼다. 빈 문서와 중복 id를 정규화한다. */
export function tiptapToDoc(json: TiptapDoc | undefined): Doc {
	const reserved = new Set<string>();
	const emitted = new Set<string>();
	collectReservedIds(json?.content, reserved);
	const blocks = tiptapListToBlocks(json?.content, reserved, emitted);
	if (blocks.length === 0) {
		return { blocks: [{ id: allocateId(reserved, emitted, undefined), type: "paragraph", content: [] }] };
	}
	return { blocks };
}
