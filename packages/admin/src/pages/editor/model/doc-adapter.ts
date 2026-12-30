import type { Block, Doc } from "../../../data/types.ts";
import { type BlockIds, blockIdsOf, createBlockIds } from "./block-ids.ts";
import { type BlockRegistry, NO_CUSTOM_BLOCKS } from "./block-registry.ts";
import { customNodeToBlock, customToTiptap } from "./custom-adapter.ts";
import { footnoteSectionOf, restoreFootnotes } from "./footnotes.ts";
import { type InlineNode, inlinesToTiptap, tiptapToInlines } from "./inline-adapter.ts";
import { type MarkRegistry, NO_CUSTOM_MARKS } from "./mark-registry.ts";
import { mediaBlockToTiptap, mediaNodeToBlock } from "./media-adapter.ts";
import { MAX_DEPTH } from "./pasted-block.ts";
import { tableNodeToBlock, tableToTiptap } from "./table-adapter.ts";
import { alignAttrs } from "./text-align.ts";
import { extraAttrsOf, mergeExtraAttrs, type TiptapDoc, type TiptapNode } from "./tiptap-json.ts";

/** 문서를 여는 동안 함께 쓰는 것: 새 id 창구, 등록된 맞춤 블록, 지금 블록의 단계(최상위가 1). */
interface Opening {
	ids: BlockIds;
	registry: BlockRegistry;
	marks: MarkRegistry;
	depth: number;
}

const inner = (at: Opening): Opening => ({ ...at, depth: at.depth + 1 });

/** 코드 블록의 글. 줄바꿈 인라인은 `\n`이고, 글이 아닌 것은 뺀다(`docs/refactor/render.md` 3.1). */
const codeTextOf = (block: Block): string =>
	(block.content ?? [])
		.map((item) => (item.type === "text" ? item.text : item.type === "hardBreak" ? "\n" : ""))
		.join("");

/** 문단·제목·코드 블록을 TipTap 노드로 바꾼다. */
function textBlockToTiptap(block: Block, marks: MarkRegistry): TiptapNode {
	if (block.type === "codeBlock") {
		const language = typeof block.attrs?.language === "string" ? block.attrs.language : null;
		const extraAttrs = extraAttrsOf(block.attrs, ["language"]);
		const text = codeTextOf(block);
		const content = text === "" ? undefined : [{ type: "text", text }];
		const attrs = { blockId: block.id, language, ...(extraAttrs ? { extraAttrs } : {}) };
		return content ? { type: "codeBlock", attrs, content } : { type: "codeBlock", attrs };
	}
	const content = inlinesToTiptap(block.content, marks);
	const own = {
		...(block.type === "heading" ? { level: Number(block.attrs?.level ?? 2) } : {}),
		...alignAttrs(block.attrs),
	};
	const extraAttrs = extraAttrsOf(block.attrs, Object.keys(own));
	const attrs = { blockId: block.id, ...own, ...(extraAttrs ? { extraAttrs } : {}) };
	return content ? { type: block.type, attrs, content } : { type: block.type, attrs };
}

/** 블록의 속성 중 편집기가 노드 속성으로 직접 다루는 것. 적어 둔 시작 번호 `1`은 기본값과 구별되도록 추가 속성에 둔다. */
function ownAttrsOf(block: Block): Record<string, unknown> {
	if (block.type === "quote") return alignAttrs(block.attrs);
	const start = block.type === "orderedList" ? block.attrs?.start : undefined;
	return typeof start === "number" && start !== 1 ? { start } : {};
}

/** 편집기가 담을 수 있는 가장 작은 빈 문단. 변환기가 만드는 블록도 열 때부터 id를 갖는다(첫 입력에 id가 붙어 한글 조합이 끊기지 않게). */
const emptyParagraph = (ids: BlockIds): TiptapNode => ({ type: "paragraph", attrs: { blockId: ids.take(undefined) } });

/** 컨테이너 노드의 속성. */
function containerAttrs(block: Block): Record<string, unknown> {
	const own = ownAttrsOf(block);
	const extraAttrs = extraAttrsOf(block.attrs, Object.keys(own));
	return { blockId: block.id, ...own, ...(extraAttrs ? { extraAttrs } : {}) };
}

/** 자식 블록을 담는 Monti 컨테이너 블록을 TipTap 컨테이너 노드로 바꾼다. 자식이 없으면 빈 문단 하나를 담는다. */
function containerToTiptap(type: string, block: Block, at: Opening): TiptapNode {
	const content = block.children?.length
		? block.children.map((child) => blockToTiptap(child, inner(at)))
		: [emptyParagraph(at.ids)];
	return { type, attrs: containerAttrs(block), content };
}

/** 표에 적힌 값만 찾는다. 종류 이름이 `constructor` 같은 객체의 기본 이름이어도 물려받은 것을 집지 않는다. */
const ownValue = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined =>
	Object.hasOwn(table, key) ? table[key] : undefined;

/** 목록 블록이 되는 TipTap 목록과 항목. */
const LISTS: Record<string, { list: string; item: string }> = {
	bulletList: { list: "bulletList", item: "listItem" },
	orderedList: { list: "orderedList", item: "listItem" },
	checklist: { list: "taskList", item: "taskItem" },
};

/** 편집기의 목록 항목은 문단으로 시작한다. 다른 블록으로 시작하는 항목은 담을 수 없다. */
const isEditableItem = (block: Block): boolean =>
	block.type === "listItem" && (!block.children?.length || block.children[0]?.type === "paragraph");

/** 목록 항목을 바꾼다. 할 일은 완료 여부가 적혀 있지 않으면 `false`다. */
function itemToTiptap(type: string, block: Block, at: Opening): TiptapNode {
	if (type !== "taskItem") return containerToTiptap(type, block, at);
	const { checked, ...rest } = block.attrs ?? {};
	const node = containerToTiptap(type, { ...block, attrs: rest }, at);
	return { ...node, attrs: { ...node.attrs, checked: checked === true } };
}

/** 목록을 바꾼다. 빈 목록은 빈 항목 하나를 담고, 편집기가 담을 수 없는 항목이 있으면 목록을 통째로 원형 보존한다. */
function listToTiptap({ list, item }: { list: string; item: string }, block: Block, at: Opening): TiptapNode {
	const items = block.children ?? [];
	if (!items.every(isEditableItem)) return rawToTiptap(block);
	const content =
		items.length > 0
			? items.map((each) => itemToTiptap(item, each, inner(at)))
			: [{ type: item, attrs: { blockId: at.ids.take(undefined) }, content: [emptyParagraph(at.ids)] }];
	return { type: list, attrs: containerAttrs(block), content };
}

/** 편집기가 다루지 않는 블록을 원형 그대로 보관하는 노드. */
function rawToTiptap(block: Block): TiptapNode {
	return { type: "montiRawBlock", attrs: { blockId: block.id, raw: structuredClone(block) } };
}

/** 등록된 맞춤 블록을 전용 노드로 바꾼다. 등록되지 않았거나 담을 수 없거나 너무 깊으면 원형 그대로 보관한다. */
function customBlockToTiptap(block: Block, at: Opening): TiptapNode {
	const custom = at.depth > MAX_DEPTH ? undefined : at.registry.get(block.type);
	if (!custom) return rawToTiptap(block);
	const node = customToTiptap(block, custom, {
		toNode: (child) => blockToTiptap(child, inner(at)),
		toInlines: (content) => inlinesToTiptap(content, at.marks),
		emptyParagraph: () => emptyParagraph(at.ids),
	});
	return node ?? rawToTiptap(block);
}

/** Monti 블록 하나를 TipTap 노드로 바꾼다. 미등록 블록, 비정상 표, 목록 밖의 항목은 `montiRawBlock`에 원형 그대로 보관한다. */
function blockToTiptap(block: Block, at: Opening): TiptapNode {
	const list = ownValue(LISTS, block.type);
	if (list) return listToTiptap(list, block, at);
	switch (block.type) {
		case "paragraph":
		case "heading":
		case "codeBlock":
			return textBlockToTiptap(block, at.marks);
		case "divider": {
			const extraAttrs = extraAttrsOf(block.attrs, []);
			return { type: "horizontalRule", attrs: { blockId: block.id, ...(extraAttrs ? { extraAttrs } : {}) } };
		}
		case "quote":
			return containerToTiptap("blockquote", block, at);
		case "image":
		case "file":
			return mediaBlockToTiptap(block.type, block);
		case "table":
			return tableToTiptap(block, at.marks) ?? rawToTiptap(block);
		default:
			return customBlockToTiptap(block, at);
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
		const attrs = mergeExtraAttrs(alignAttrs(node.attrs), extra);
		return attrs
			? { id, type: "paragraph", attrs, content: tiptapToInlines(node.content) }
			: { id, type: "paragraph", content: tiptapToInlines(node.content) };
	}
	if (node.type === "heading") {
		const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 2)));
		const attrs = mergeExtraAttrs({ level, ...alignAttrs(node.attrs) }, extra);
		return { id, type: "heading", attrs, content: tiptapToInlines(node.content) };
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
	const own: Record<string, unknown> = node.type === "blockquote" ? alignAttrs(node.attrs) : {};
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
		// 원형 안쪽 id는 복제할 때 플러그인이 새로 준다. 여기서는 바깥 id를 노드의 `blockId`로 맞추고,
		// 남은 겹침은 `normalizeRawBlock`이 마지막으로 막는다(`ADM-EDT-38`).
		const raw = node.attrs.raw as Block;
		const { blockId } = node.attrs;
		return normalizeRawBlock(typeof blockId === "string" && blockId !== "" ? { ...raw, id: blockId } : raw, ids);
	}
	const id = ids.take(node.attrs?.blockId);
	const container = ownValue(CONTAINERS, node.type);
	if (container) return containerNodeToBlock(container, node, id, ids);
	if (node.type === "image" || node.type === "file") return mediaNodeToBlock(node.type, node, id);
	if (node.type === "table") return tableNodeToBlock(node, id);
	return (
		customNodeToBlock(node, id, (nodes) => nodesToBlocks(nodes, ids)) ??
		leafNodeToBlock(node, id, node.attrs?.extraAttrs)
	);
}

/** 노드 하나와 그 안의 것만 블록으로 바꾼다(붙여넣은 블록의 검사, 컴포넌트에 넘기는 블록). */
export const nodeToBlock = (node: TiptapNode): Block | null => tiptapNodeToBlock(node, createBlockIds([node]));

/** TipTap 자식 노드 배열을 Monti 블록 배열로 바꾼다. */
function nodesToBlocks(nodes: readonly TiptapNode[] | undefined, ids: BlockIds): Block[] {
	return (nodes ?? []).map((child) => tiptapNodeToBlock(child, ids)).filter((block): block is Block => block !== null);
}

/** Monti `Doc`을 TipTap JSON 문서로 바꾼다. `registry`의 맞춤 블록은 전용 노드가, `marks`의 맞춤 마크는 전용 마크가 된다. 최상위 각주는 맨 아래 `footnoteSection`에 번호순으로 모은다. */
export function docToTiptap(
	doc: Doc | undefined,
	registry: BlockRegistry = NO_CUSTOM_BLOCKS,
	marks: MarkRegistry = NO_CUSTOM_MARKS,
): TiptapDoc {
	const ids = blockIdsOf(doc?.blocks ?? []);
	const at: Opening = { ids, registry, marks, depth: 1 };
	const blocks = (doc?.blocks ?? []).filter((block) => block.type !== "footnote");
	const content = blocks.length > 0 ? blocks.map((block) => blockToTiptap(block, at)) : [emptyParagraph(ids)];
	const section = footnoteSectionOf(doc ?? { blocks: [] }, marks);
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
