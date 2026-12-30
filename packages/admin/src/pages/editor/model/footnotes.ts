import type { Block, Doc } from "../../../data/types.ts";
import type { BlockIds } from "./block-ids.ts";
import { type InlineNode, inlinesToTiptap, tiptapToInlines } from "./inline-adapter.ts";
import type { MarkRegistry } from "./mark-registry.ts";
import { extraAttrsOf, mergeExtraAttrs, type TiptapNode } from "./tiptap-json.ts";

/** 본문 첫 참조 순서로 매긴 각주 번호와, 본문에서 아무도 가리키지 않는 각주. */
export interface FootnoteNumbers {
	numbers: ReadonlyMap<string, number>;
	unreferenced: readonly string[];
}

/** 참조가 글로 보이는 블록. `codeBlock` · `footnote` · 미등록 블록 안의 참조는 번호를 받지 않는다. */
const TEXT_BLOCKS = new Set(["paragraph", "heading"]);
const CONTAINER_BLOCKS = new Set(["bulletList", "orderedList", "checklist", "listItem", "quote"]);

const refIdsIn = (inlines: unknown): string[] =>
	(Array.isArray(inlines) ? (inlines as (InlineNode | null)[]) : []).flatMap((inline) =>
		inline?.type === "footnoteRef" ? [inline.id] : [],
	);

/** 블록 안의 각주 참조 id를 읽는 순서대로 모은다. */
export function footnoteRefIds(blocks: readonly Block[]): string[] {
	return blocks.flatMap((block) => {
		if (TEXT_BLOCKS.has(block.type)) return refIdsIn(block.content);
		if (CONTAINER_BLOCKS.has(block.type)) return footnoteRefIds(block.children ?? []);
		if (block.type !== "table" || !Array.isArray(block.attrs?.rows)) return [];
		return block.attrs.rows.flatMap((row: unknown) => (Array.isArray(row) ? row.flatMap(refIdsIn) : []));
	});
}

/** 읽는 순서의 참조와 있는 각주로 번호를 매긴다. 없는 각주를 가리키는 참조는 번호를 쓰지 않는다. */
export function assignFootnoteNumbers(refIds: readonly string[], footnoteIds: readonly string[]): FootnoteNumbers {
	const known = new Set(footnoteIds);
	const numbers = new Map<string, number>();
	for (const id of refIds) {
		if (known.has(id) && !numbers.has(id)) numbers.set(id, numbers.size + 1);
	}
	return { numbers, unreferenced: footnoteIds.filter((id) => !numbers.has(id)) };
}

/** 문서의 각주에 본문 첫 참조 순서대로 `1`부터 번호를 매긴다. */
export function numberFootnotes(doc: Doc): FootnoteNumbers {
	const footnoteIds = doc.blocks.filter((block) => block.type === "footnote").map((block) => block.id);
	return assignFootnoteNumbers(footnoteRefIds(doc.blocks), footnoteIds);
}

/** 번호순으로, 번호가 없는 각주는 원래 순서로 뒤에 세운다. */
export function sortByFootnoteNumber<T>(items: readonly T[], idOf: (item: T) => string, of: FootnoteNumbers): T[] {
	const rank = (item: T) => of.numbers.get(idOf(item)) ?? Number.POSITIVE_INFINITY;
	return items.toSorted((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
}

/**
 * 불러온 각주가 원래 있던 곳. 편집기는 각주를 모두 아래에 모으므로, 저장할 때 이것을 보고 제자리로 돌려놓는다.
 * `after`는 바로 앞 본문 블록의 id(맨 앞이면 `null`), 뒤에 본문 블록이 없던 각주는 `tail`이다.
 */
interface FootnoteOrigin {
	index: number;
	after: string | null;
	tail: boolean;
}

/** 최상위 각주 블록들을 번호순 `footnoteSection` 하나로 바꾼다. 각주가 없으면 만들지 않는다. */
export function footnoteSectionOf(doc: Doc, marks: MarkRegistry): TiptapNode | null {
	const lastBody = doc.blocks.findLastIndex((block) => block.type !== "footnote");
	let after: string | null = null;
	const placed: { block: Block; origin: FootnoteOrigin }[] = [];
	doc.blocks.forEach((block, index) => {
		if (block.type === "footnote") placed.push({ block, origin: { index, after, tail: index > lastBody } });
		else after = block.id;
	});
	if (placed.length === 0) return null;
	const sorted = sortByFootnoteNumber(placed, ({ block }) => block.id, numberFootnotes(doc));
	return {
		type: "footnoteSection",
		content: sorted.map(({ block, origin }) => footnoteToTiptap(block, origin, marks)),
	};
}

/** 각주 본문 안의 각주 참조는 그릴 곳이 없으므로 뺀다. */
const withoutRefs = (inlines: readonly InlineNode[] | undefined): InlineNode[] =>
	(inlines ?? []).filter((inline) => inline.type !== "footnoteRef");

function footnoteToTiptap(block: Block, origin: FootnoteOrigin, marks: MarkRegistry): TiptapNode {
	const extraAttrs = extraAttrsOf(block.attrs, []);
	const content = inlinesToTiptap(withoutRefs(block.content), marks);
	const attrs = { blockId: block.id, origin, ...(extraAttrs ? { extraAttrs } : {}) };
	return content ? { type: "footnote", attrs, content } : { type: "footnote", attrs };
}

function footnoteNodeToBlock(node: TiptapNode, ids: BlockIds): Block {
	const id = ids.take(node.attrs?.blockId);
	const attrs = mergeExtraAttrs({}, node.attrs?.extraAttrs);
	const content = withoutRefs(tiptapToInlines(node.content));
	return attrs ? { id, type: "footnote", attrs, content } : { id, type: "footnote", content };
}

/** 본문 블록 사이에 각주를 돌려놓는다. 새 각주와 앞 블록이 사라진 각주는 맨 뒤에 둔다. */
export function restoreFootnotes(body: readonly Block[], section: TiptapNode | undefined, ids: BlockIds): Block[] {
	const bodyIds = new Set(body.map((block) => block.id));
	const tail: { index: number; block: Block }[] = [];
	const following = new Map<string | null, { index: number; block: Block }[]>();
	for (const node of section?.content ?? []) {
		const origin = node.attrs?.origin as FootnoteOrigin | null | undefined;
		const entry = { index: origin?.index ?? Number.POSITIVE_INFINITY, block: footnoteNodeToBlock(node, ids) };
		const stays = origin && !origin.tail && (origin.after === null || bodyIds.has(origin.after));
		if (stays) following.set(origin.after, [...(following.get(origin.after) ?? []), entry]);
		else tail.push(entry);
	}
	const inOrder = (entries: { index: number; block: Block }[] = []) =>
		entries.toSorted((a, b) => (a.index === b.index ? 0 : a.index - b.index)).map(({ block }) => block);
	return [
		...inOrder(following.get(null)),
		...body.flatMap((block) => [block, ...inOrder(following.get(block.id))]),
		...inOrder(tail),
	];
}
