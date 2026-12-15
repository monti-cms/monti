import type { Block, Doc } from "../../../data/types.ts";
import { type BlockIds, createBlockIds } from "./block-ids.ts";
import { footnoteSectionOf, restoreFootnotes } from "./footnotes.ts";
import { type InlineNode, inlinesToTiptap, tiptapToInlines } from "./inline-adapter.ts";
import { mediaBlockToTiptap, mediaNodeToBlock } from "./media-adapter.ts";
import { tableNodeToBlock, tableToTiptap } from "./table-adapter.ts";
import { extraAttrsOf, mergeExtraAttrs, type TiptapDoc, type TiptapNode } from "./tiptap-json.ts";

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

/** 블록의 속성 중 편집기가 노드 속성으로 직접 다루는 것. 적어 둔 시작 번호 `1`은 기본값과 구별되도록 추가 속성에 둔다. */
function ownAttrsOf(block: Block): Record<string, unknown> {
	const start = block.type === "orderedList" ? block.attrs?.start : undefined;
	return typeof start === "number" && start !== 1 ? { start } : {};
}

/** 자식 블록을 담는 Monti 컨테이너 블록을 TipTap 컨테이너 노드로 바꾼다. */
function containerToTiptap(type: string, block: Block): TiptapNode {
	const own = ownAttrsOf(block);
	const extraAttrs = extraAttrsOf(block.attrs, Object.keys(own));
	const children = block.children?.length ? block.children.map(blockToTiptap) : [{ type: "paragraph" }];
	return { type, attrs: { blockId: block.id, ...own, ...(extraAttrs ? { extraAttrs } : {}) }, content: children };
}

/** 체크리스트를 TipTap `taskList`로 바꾼다. 항목의 완료 여부는 적혀 있지 않으면 `false`다. */
function checklistToTiptap(block: Block): TiptapNode | null {
	const items = block.children ?? [];
	if (items.length === 0 || items.some((item) => item.type !== "listItem")) return null;
	const list = containerToTiptap("taskList", { ...block, children: [] });
	const content = items.map((item) => {
		const { checked, ...rest } = item.attrs ?? {};
		const node = containerToTiptap("taskItem", { ...item, attrs: rest });
		return { ...node, attrs: { ...node.attrs, checked: checked === true } };
	});
	return { ...list, content };
}

/** 편집기가 다루지 않는 블록을 원형 그대로 보관하는 노드. */
function rawToTiptap(block: Block): TiptapNode {
	return { type: "montiRawBlock", attrs: { blockId: block.id, raw: structuredClone(block) } };
}

/** Monti 블록 하나를 TipTap 노드로 바꾼다. 미등록 블록과 비정상 표는 `montiRawBlock`에 원형 그대로 보관한다. */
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
		case "checklist":
			return checklistToTiptap(block) ?? rawToTiptap(block);
		case "image":
		case "file":
			return mediaBlockToTiptap(block.type, block);
		case "table":
			return tableToTiptap(block) ?? rawToTiptap(block);
		default:
			return rawToTiptap(block);
	}
}

/** 보존용 raw 블록 트리 안의 모든 id를 중복 없이 정규화한다. */
function normalizeRawBlock(block: Block, ids: BlockIds): Block {
	const id = ids.take(block.id);
	const children = Array.isArray(block.children)
		? block.children.map((child) => normalizeRawBlock(child, ids))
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

/** 컨테이너 노드가 되는 Monti 블록 종류. */
const CONTAINERS: Record<string, string> = {
	blockquote: "quote",
	bulletList: "bulletList",
	orderedList: "orderedList",
	listItem: "listItem",
	taskList: "checklist",
	taskItem: "listItem",
};

/** 컨테이너 TipTap 노드를 Monti 블록으로 바꾼다. 번호 목록의 시작 번호 `1`은 기본값이라 적지 않는다. */
function containerNodeToBlock(type: string, node: TiptapNode, id: string, ids: BlockIds): Block {
	const own: Record<string, unknown> = {};
	if (node.type === "taskItem") own.checked = node.attrs?.checked === true;
	if (node.type === "orderedList" && typeof node.attrs?.start === "number" && node.attrs.start !== 1) {
		own.start = node.attrs.start;
	}
	const attrs = mergeExtraAttrs(own, node.attrs?.extraAttrs);
	const children = nodesToBlocks(node.content, ids);
	return attrs ? { id, type, attrs, children } : { id, type, children };
}

/** TipTap 노드 하나를 Monti `Block`으로 바꾼다. */
function tiptapNodeToBlock(node: TiptapNode, ids: BlockIds): Block | null {
	if (node.type === "montiRawBlock" && node.attrs?.raw && typeof node.attrs.raw === "object") {
		return normalizeRawBlock(node.attrs.raw as Block, ids);
	}
	const id = ids.take(node.attrs?.blockId);
	const container = CONTAINERS[node.type];
	if (container) return containerNodeToBlock(container, node, id, ids);
	if (node.type === "image" || node.type === "file") return mediaNodeToBlock(node.type, node, id);
	if (node.type === "table") return tableNodeToBlock(node, id);
	return leafNodeToBlock(node, id, node.attrs?.extraAttrs);
}

/** TipTap 자식 노드 배열을 Monti 블록 배열로 바꾼다. */
function nodesToBlocks(nodes: readonly TiptapNode[] | undefined, ids: BlockIds): Block[] {
	return (nodes ?? []).map((child) => tiptapNodeToBlock(child, ids)).filter((block): block is Block => block !== null);
}

/** Monti `Doc`을 TipTap JSON 문서로 바꾼다. 최상위 각주는 맨 아래 `footnoteSection`에 번호순으로 모은다. */
export function docToTiptap(doc: Doc | undefined): TiptapDoc {
	const blocks = (doc?.blocks ?? []).filter((block) => block.type !== "footnote");
	const content: TiptapNode[] = blocks.length > 0 ? blocks.map(blockToTiptap) : [{ type: "paragraph" }];
	const section = footnoteSectionOf(doc ?? { blocks: [] });
	return { type: "doc", content: section ? [...content, section] : content };
}

/** TipTap JSON 문서를 유효한 Monti `Doc`으로 바꾼다. 빈 문서와 중복 id를 정규화한다. */
export function tiptapToDoc(json: TiptapDoc | undefined): Doc {
	const nodes = json?.content ?? [];
	const ids = createBlockIds(nodes);
	const body = nodesToBlocks(
		nodes.filter((node) => node.type !== "footnoteSection"),
		ids,
	);
	const blocks = restoreFootnotes(
		body,
		nodes.find((node) => node.type === "footnoteSection"),
		ids,
	);
	return { blocks: blocks.length > 0 ? blocks : [{ id: ids.take(undefined), type: "paragraph", content: [] }] };
}
