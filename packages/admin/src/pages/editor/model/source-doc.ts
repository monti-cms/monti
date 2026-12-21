import type { Block, Doc } from "../../../data/types.ts";
import { numberFootnotes } from "./footnotes.ts";

// 원문 본문을 블록 하나씩 떼어 읽을 수 있게 다듬고, 컨테이너 문맥(인용 · 목록 표시 · 체크박스 · 각주 번호)을 함께 뽑는다.

type Inline = NonNullable<Block["content"]>[number];

/** render가 본문 자리에 그리는 블록. 나머지(각주 · 사이트의 맞춤 블록)는 대신 그릴 모습이 있어야 한다. */
const READABLE: ReadonlySet<string> = new Set([
	"paragraph",
	"heading",
	"codeBlock",
	"bulletList",
	"orderedList",
	"checklist",
	"listItem",
	"quote",
	"divider",
	"image",
	"file",
	"table",
]);

/** 표의 칸은 `attrs` 안에 있어 모양이 정해져 있지 않다. 칸 안에 `null`이 있을 수 있다. */
type LooseInline = Inline | null;

const isInlineList = (value: unknown): value is LooseInline[] => Array.isArray(value);

/** 표의 칸들. 줄이나 칸의 모양이 어긋나면 없는 것으로 본다. */
const cellsOf = ({ type, attrs }: Block): LooseInline[][] =>
	type === "table" && Array.isArray(attrs?.rows) ? attrs.rows.filter(Array.isArray).flat().filter(isInlineList) : [];

/** 각주 표시를 위첨자 `[N]`으로 바꾼다. 번호가 없는 표시는 뺀다. */
function numbered(inlines: readonly LooseInline[], numbers: ReadonlyMap<string, number>): Inline[] {
	return inlines.flatMap((inline): Inline[] => {
		if (inline === null) return [];
		if (inline.type !== "footnoteRef") return [inline];
		const number = numbers.get(inline.id);
		return number === undefined ? [] : [{ type: "text", text: `[${number}]`, marks: [{ type: "sup" }] }];
	});
}

/** 표 칸 안의 각주 표시도 번호로 바꾼 속성. */
function numberedAttrs(block: Block, numbers: ReadonlyMap<string, number>): Block["attrs"] {
	if (block.type !== "table" || !Array.isArray(block.attrs?.rows)) return block.attrs;
	const rows = block.attrs.rows.map((row: unknown) =>
		Array.isArray(row) ? row.map((cell) => (isInlineList(cell) ? numbered(cell, numbers) : cell)) : row,
	);
	return { ...block.attrs, rows };
}

/** 각주는 본문 내용만 문단으로 풀고(번호·구분선은 SourcePane이 `FootnoteItem`으로 그린다), 모르는 블록은 종류 이름과 함께 보인다. */
function readableBlock(block: Block, numbers: ReadonlyMap<string, number>): Block {
	const { id, type, attrs, children } = block;
	const content = block.content && numbered(block.content, numbers);
	if (type === "footnote") {
		return { id, type: "paragraph", content: content ?? [] };
	}
	const inside = children?.map((child) => readableBlock(child, numbers));
	if (READABLE.has(type)) {
		const own = attrs === undefined ? {} : { attrs: numberedAttrs(block, numbers) };
		return { id, type, ...own, ...(content ? { content } : {}), ...(inside ? { children: inside } : {}) };
	}
	const name: Block = {
		id: `${id}-type`,
		type: "paragraph",
		content: [{ type: "text", text: type, marks: [{ type: "code" }] }],
	};
	const words: Block[] = content?.length ? [{ id: `${id}-text`, type: "paragraph", content }] : [];
	return { id, type: "quote", children: [name, ...words, ...(inside ?? [])] };
}

/** 블록마다 떼어 그려도 읽을 수 있는 원문. 블록의 `id`와 짜임은 그대로다. */
export function readableDoc(doc: Doc): Doc {
	const { numbers } = numberFootnotes(doc);
	return { ...doc, blocks: doc.blocks.map((block) => readableBlock(block, numbers)) };
}

/** 말단 블록을 감싸던 컨테이너의 시각 문맥. */
export interface BlockPresentation {
	/** 인용(`quote`) 안에 있던 블록이면 왼쪽 세로선을 살린다. */
	inQuote?: true;
	/** 목록 항목 앞 표시: 불릿, 번호, 체크박스. */
	marker?: { kind: "bullet" } | { kind: "ordered"; text: string } | { kind: "check"; checked: boolean };
	/** 각주 블록의 번호(미참조면 `undefined`). */
	footnote?: { number: number | undefined; first: boolean };
}

const firstLeaf = (block: Block): Block => {
	const [first] = block.children ?? [];
	return first ? firstLeaf(first) : block;
};

function listMarkerOf(parent: Block, item: Block, index: number): BlockPresentation["marker"] {
	if (parent.type === "bulletList") return { kind: "bullet" };
	if (parent.type === "checklist") return { kind: "check", checked: item.attrs?.checked === true };
	if (parent.type !== "orderedList") return undefined;
	const start = Number.isInteger(parent.attrs?.start) ? Math.max(1, Number(parent.attrs?.start)) : 1;
	return { kind: "ordered", text: `${start + index}.` };
}

function collectPresentations(
	blocks: readonly Block[],
	numbers: ReadonlyMap<string, number>,
	inQuote: boolean,
	seenFootnote: { done: boolean },
	found: Map<string, BlockPresentation>,
): void {
	for (const block of blocks) {
		const nextQuote = inQuote || block.type === "quote";
		if (block.type === "footnote") {
			const first = !seenFootnote.done;
			seenFootnote.done = true;
			found.set(block.id, { footnote: { number: numbers.get(block.id), first } });
			continue;
		}
		const children = block.children ?? [];
		if (children.length === 0) {
			if (nextQuote) found.set(block.id, { ...(found.get(block.id) ?? {}), inQuote: true });
			continue;
		}
		children.forEach((item, index) => {
			const marker = listMarkerOf(block, item, index);
			if (marker) {
				const leafId = firstLeaf(item).id;
				found.set(leafId, { ...(found.get(leafId) ?? {}), marker });
			}
		});
		collectPresentations(children, numbers, nextQuote, seenFootnote, found);
	}
}

/** 말단 블록 `id`마다 인용 · 목록 · 체크박스 · 각주 시각 문맥을 구한다. */
export function blockPresentations(doc: Doc | undefined): ReadonlyMap<string, BlockPresentation> {
	const found = new Map<string, BlockPresentation>();
	if (!doc) return found;
	const { numbers } = numberFootnotes(doc);
	collectPresentations(doc.blocks, numbers, false, { done: false }, found);
	return found;
}

/** 비교할 블록의 글. 표는 칸마다, 줄바꿈은 빈칸 하나로 잇는다. */
export const comparableText = (block: Block): string =>
	[block.content ?? [], ...cellsOf(block)]
		.map((inlines) => inlines.map((inline) => (inline?.type === "text" ? inline.text : " ")).join(""))
		.join(" ")
		.trim();
