import type { Block, Doc } from "../../../data/types.ts";

/** TipTap JSON 마크 모양 (순수 데이터, TipTap 런타임 의존성 없음). */
interface TiptapMark {
	type: string;
	attrs?: Record<string, unknown>;
}

/** TipTap JSON 노드 모양. */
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

const PRESERVED_MARKS = new Set(["bold", "italic", "underline", "strike", "code", "sup", "sub", "link"]);

/** 중복되지 않는 새 블록 id를 발급한다. */
function allocateId(used: Set<string>, preferred: unknown): string {
	if (typeof preferred === "string" && preferred !== "" && !used.has(preferred)) {
		used.add(preferred);
		return preferred;
	}
	let index = used.size + 1;
	while (used.has(`b-${index}`)) index += 1;
	const id = `b-${index}`;
	used.add(id);
	return id;
}

/** Monti 마크를 TipTap 마크로 바꾼다. */
function montiMarkToTiptap(mark: MontiMark): TiptapMark {
	const { type, ...rest } = mark;
	const attrs = Object.keys(rest).length > 0 ? rest : undefined;
	return attrs === undefined ? { type } : { type, attrs };
}

/** TipTap 마크를 Monti 마크로 바꾼다. */
function tiptapMarkToMonti(mark: TiptapMark): MontiMark | null {
	if (!PRESERVED_MARKS.has(mark.type)) return null;
	if (mark.type === "link") {
		const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : undefined;
		return href === undefined ? { type: "link" } : { type: "link", href };
	}
	return { type: mark.type };
}

/** Monti 인라인 노드 배열을 TipTap 인라인 노드 배열로 바꾼다. */
function inlinesToTiptap(inlines: readonly InlineNode[] | undefined): TiptapNode[] | undefined {
	if (!inlines || inlines.length === 0) return undefined;
	const nodes: TiptapNode[] = [];
	for (const inline of inlines) {
		if (inline.type === "hardBreak") {
			nodes.push({ type: "hardBreak" });
		} else if (inline.type === "footnoteRef") {
			nodes.push({ type: "montiFootnoteRef", attrs: { id: inline.id } });
		} else if (inline.text !== "") {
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
		if (node.type === "hardBreak") {
			out.push({ type: "hardBreak" });
		} else if (node.type === "montiFootnoteRef" && typeof node.attrs?.id === "string") {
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
		const text = (block.content ?? []).map((item) => (item.type === "text" ? item.text : "")).join("");
		const content = text === "" ? undefined : [{ type: "text", text }];
		return content
			? { type: "codeBlock", attrs: { blockId: block.id, language }, content }
			: { type: "codeBlock", attrs: { blockId: block.id, language } };
	}
	const content = inlinesToTiptap(block.content);
	const attrs =
		block.type === "heading" ? { blockId: block.id, level: Number(block.attrs?.level ?? 2) } : { blockId: block.id };
	return content ? { type: block.type, attrs, content } : { type: block.type, attrs };
}

/** Monti 블록 하나를 TipTap 노드로 바꾼다. 슬라이스 1 밖 블록은 `montiRawBlock`에 원형 그대로 보관한다. */
function blockToTiptap(block: Block): TiptapNode {
	switch (block.type) {
		case "paragraph":
		case "heading":
		case "codeBlock":
			return textBlockToTiptap(block);
		case "divider":
			return { type: "horizontalRule", attrs: { blockId: block.id } };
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

/** 자식 블록을 담는 Monti 컨테이너 블록을 TipTap 컨테이너 노드로 바꾼다. */
function containerToTiptap(type: string, block: Block): TiptapNode {
	const children = block.children?.length ? block.children.map(blockToTiptap) : [{ type: "paragraph" }];
	return { type, attrs: { blockId: block.id }, content: children };
}

/** 보존용 raw 블록 트리 안의 모든 id를 중복 없이 정규화한다. */
function normalizeRawBlock(block: Block, used: Set<string>): Block {
	const id = allocateId(used, block.id);
	const children = block.children?.map((child) => normalizeRawBlock(child, used));
	return children ? { ...structuredClone(block), id, children } : { ...structuredClone(block), id };
}

/** 코드 블록 TipTap 노드를 Monti `codeBlock`으로 바꾼다. */
function codeNodeToBlock(node: TiptapNode, id: string): Block {
	const language =
		typeof node.attrs?.language === "string" && node.attrs.language !== "" ? node.attrs.language : undefined;
	const text = (node.content ?? []).map((item) => item.text ?? "").join("");
	const content: InlineNode[] = text === "" ? [] : [{ type: "text", text }];
	return language === undefined
		? { id, type: "codeBlock", content }
		: { id, type: "codeBlock", attrs: { language }, content };
}

/** TipTap 노드 하나를 Monti `Block`으로 바꾼다. */
function tiptapNodeToBlock(node: TiptapNode, used: Set<string>): Block | null {
	if (node.type === "montiRawBlock" && node.attrs?.raw && typeof node.attrs.raw === "object") {
		return normalizeRawBlock(node.attrs.raw as Block, used);
	}
	const id = allocateId(used, node.attrs?.blockId);
	switch (node.type) {
		case "paragraph":
			return { id, type: "paragraph", content: tiptapToInlines(node.content) };
		case "heading": {
			const level = Math.min(3, Math.max(1, Number(node.attrs?.level ?? 2)));
			return { id, type: "heading", attrs: { level }, content: tiptapToInlines(node.content) };
		}
		case "codeBlock":
			return codeNodeToBlock(node, id);
		case "horizontalRule":
			return { id, type: "divider" };
		case "blockquote":
			return { id, type: "quote", children: tiptapListToBlocks(node.content, used) };
		case "bulletList":
			return { id, type: "bulletList", children: tiptapListToBlocks(node.content, used) };
		case "orderedList":
			return { id, type: "orderedList", children: tiptapListToBlocks(node.content, used) };
		case "listItem":
			return { id, type: "listItem", children: tiptapListToBlocks(node.content, used) };
		default:
			return null;
	}
}

/** TipTap 자식 노드 배열을 Monti 블록 배열로 바꾼다. */
function tiptapListToBlocks(nodes: readonly TiptapNode[] | undefined, used: Set<string>): Block[] {
	return (nodes ?? []).map((child) => tiptapNodeToBlock(child, used)).filter((block): block is Block => block !== null);
}

/** Monti `Doc`을 TipTap JSON 문서로 바꾼다. */
export function docToTiptap(doc: Doc | undefined): TiptapDoc {
	const blocks = doc?.blocks ?? [];
	const content = blocks.length > 0 ? blocks.map(blockToTiptap) : [{ type: "paragraph" }];
	return { type: "doc", content };
}

/** TipTap JSON 문서를 유효한 Monti `Doc`으로 바꾼다. 빈 문서와 중복 id를 정규화한다. */
export function tiptapToDoc(json: TiptapDoc | undefined): Doc {
	const used = new Set<string>();
	const blocks = tiptapListToBlocks(json?.content, used);
	if (blocks.length === 0) {
		return { blocks: [{ id: allocateId(used, undefined), type: "paragraph", content: [] }] };
	}
	return { blocks };
}
