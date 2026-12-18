import type { Block, Doc } from "../../../data/types.ts";

// 원문 본문을 블록 하나씩 떼어 읽을 수 있게 다듬는다. 원문 칸은 블록마다 따로 그려, 각주 번호를 문서 전체에서 미리 매긴다.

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

const isInlineList = (value: unknown): value is Inline[] => Array.isArray(value);

/** 표의 칸들. 줄이나 칸의 모양이 어긋나면 없는 것으로 본다. */
const cellsOf = ({ type, attrs }: Block): Inline[][] =>
	type === "table" && Array.isArray(attrs?.rows) ? attrs.rows.filter(Array.isArray).flat().filter(isInlineList) : [];

/** 본문에 표시가 나온 차례로 각주 id에 번호를 매긴다. */
function footnoteNumbers(blocks: readonly Block[], numbers = new Map<string, number>()): Map<string, number> {
	for (const block of blocks) {
		if (block.type === "footnote") continue;
		for (const inline of [block.content ?? [], ...cellsOf(block)].flat()) {
			if (inline.type === "footnoteRef" && !numbers.has(inline.id)) numbers.set(inline.id, numbers.size + 1);
		}
		footnoteNumbers(block.children ?? [], numbers);
	}
	return numbers;
}

/** 각주 표시를 위첨자 번호로 바꾼다. 떼어 낸 블록에서는 가리킬 각주가 곁에 없다. */
function numbered(inlines: readonly Inline[], numbers: ReadonlyMap<string, number>): Inline[] {
	return inlines.map((inline) =>
		inline.type === "footnoteRef"
			? { type: "text", text: String(numbers.get(inline.id) ?? ""), marks: [{ type: "sup" }] }
			: inline,
	);
}

/** 표 칸 안의 각주 표시도 번호로 바꾼 속성. */
function numberedAttrs(block: Block, numbers: ReadonlyMap<string, number>): Block["attrs"] {
	if (block.type !== "table" || !Array.isArray(block.attrs?.rows)) return block.attrs;
	const rows = block.attrs.rows.map((row: unknown) =>
		Array.isArray(row) ? row.map((cell) => (isInlineList(cell) ? numbered(cell, numbers) : cell)) : row,
	);
	return { ...block.attrs, rows };
}

/** 각주는 번호를 앞세운 문단으로, 그릴 수 없는 블록은 종류 이름과 안의 글로 바꾼다. */
function readableBlock(block: Block, numbers: ReadonlyMap<string, number>): Block {
	const { id, type, attrs, children } = block;
	const content = block.content && numbered(block.content, numbers);
	if (type === "footnote") {
		const number: Inline = { type: "text", text: `${numbers.get(id) ?? "—"}. ` };
		return { id, type: "paragraph", content: [number, ...(content ?? [])] };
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
	const numbers = footnoteNumbers(doc.blocks);
	return { ...doc, blocks: doc.blocks.map((block) => readableBlock(block, numbers)) };
}

/** 비교할 블록의 글. 표는 칸마다, 줄바꿈은 빈칸 하나로 잇는다. */
export const comparableText = (block: Block): string =>
	[block.content ?? [], ...cellsOf(block)]
		.map((inlines) => inlines.map((inline) => (inline.type === "text" ? inline.text : " ")).join(""))
		.join(" ")
		.trim();
