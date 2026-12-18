import type { Block, Doc } from "../../../data/types.ts";
import { numberFootnotes } from "./footnotes.ts";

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

/** 표의 칸은 `attrs` 안에 있어 모양이 정해져 있지 않다. 칸 안에 `null`이 있을 수 있다. */
type LooseInline = Inline | null;

const isInlineList = (value: unknown): value is LooseInline[] => Array.isArray(value);

/** 표의 칸들. 줄이나 칸의 모양이 어긋나면 없는 것으로 본다. */
const cellsOf = ({ type, attrs }: Block): LooseInline[][] =>
	type === "table" && Array.isArray(attrs?.rows) ? attrs.rows.filter(Array.isArray).flat().filter(isInlineList) : [];

/** 각주 표시를 위첨자 번호로 바꾼다. 떼어 낸 블록에서는 가리킬 각주가 곁에 없다. 번호가 없는 표시는 뺀다. */
function numbered(inlines: readonly LooseInline[], numbers: ReadonlyMap<string, number>): Inline[] {
	return inlines.flatMap((inline): Inline[] => {
		if (inline === null) return [];
		if (inline.type !== "footnoteRef") return [inline];
		const number = numbers.get(inline.id);
		return number === undefined ? [] : [{ type: "text", text: String(number), marks: [{ type: "sup" }] }];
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
	const { numbers } = numberFootnotes(doc);
	return { ...doc, blocks: doc.blocks.map((block) => readableBlock(block, numbers)) };
}

/** 목록 종류마다 `index`번째 항목 앞에 설 표시. 시작 번호는 render처럼 2 이상의 정수만 쓴다. */
function markerOf({ type, attrs }: Block, item: Block, index: number): string | undefined {
	if (type === "bulletList") return "•";
	if (type === "checklist") return item.attrs?.checked === true ? "☑" : "☐";
	if (type !== "orderedList") return undefined;
	const start = Number.isInteger(attrs?.start) ? Math.max(1, Number(attrs?.start)) : 1;
	return `${start + index}.`;
}

const firstLeaf = (block: Block): Block => {
	const [first] = block.children ?? [];
	return first ? firstLeaf(first) : block;
};

/** 목록 항목마다 그 첫 말단 블록의 `id`로 찾는 표시(`•` · `1.` · `☑` · `☐`). 떼어 그린 블록 곁에는 목록이 없다. */
export function listMarkers(blocks: readonly Block[], found = new Map<string, string>()): ReadonlyMap<string, string> {
	for (const block of blocks) {
		const children = block.children ?? [];
		children.forEach((item, index) => {
			const marker = markerOf(block, item, index);
			if (marker !== undefined) found.set(firstLeaf(item).id, marker);
		});
		listMarkers(children, found);
	}
	return found;
}

/** 비교할 블록의 글. 표는 칸마다, 줄바꿈은 빈칸 하나로 잇는다. */
export const comparableText = (block: Block): string =>
	[block.content ?? [], ...cellsOf(block)]
		.map((inlines) => inlines.map((inline) => (inline?.type === "text" ? inline.text : " ")).join(""))
		.join(" ")
		.trim();
