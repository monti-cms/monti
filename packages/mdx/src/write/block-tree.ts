import type { Block } from "@monti-cms/core";
import type { BlockContent, DefinitionContent, List, ListItem, Paragraph, PhrasingContent, TableRow } from "mdast";
import { mediaAddress } from "../addresses.ts";
import { keptKindOf, textOf } from "../kept.ts";
import type { Inline } from "../marks.ts";
import { type InlineContext, inlineTree, LINE_BREAK } from "./inline-tree.ts";
import type { ComponentBlock } from "./nodes.ts";

type Content = BlockContent | DefinitionContent;

export interface BlockContext extends InlineContext {
	mediaUrl: ((id: string) => string) | undefined;
}

const stringOf = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
const numberOf = (value: unknown): number | undefined => (typeof value === "number" ? value : undefined);

const paragraph = (children: PhrasingContent[]): Paragraph[] =>
	children.length === 0 ? [] : [{ type: "paragraph", children }];

/** 미디어의 주소나 외부 주소. */
function addressOf({ mediaUrl }: BlockContext, block: Block, key: "src" | "url"): string {
	const mediaId = stringOf(block.attrs?.mediaId);
	if (mediaId !== undefined) return mediaUrl?.(mediaId) ?? mediaAddress(mediaId);
	return stringOf(block.attrs?.[key]) ?? "";
}

function imageTree(context: BlockContext, block: Block): Content[] {
	const { alt, caption } = block.attrs ?? {};
	const title = stringOf(caption) || null;
	return paragraph([{ type: "image", url: addressOf(context, block, "src"), alt: stringOf(alt) ?? "", title }]);
}

/** 외부 파일은 링크 문단과 구분되게 컴포넌트로 쓴다. */
function fileTree(context: BlockContext, block: Block): Content[] {
	const label = stringOf(block.attrs?.label);
	const url = addressOf(context, block, "url");
	if (block.attrs?.mediaId === undefined && url !== "") {
		return [{ type: "componentBlock", name: "file", attrs: { url, label }, children: [] }];
	}
	return paragraph([{ type: "link", url, children: label ? [{ type: "text", value: label }] : [] }]);
}

function codeTree(block: Block): Content[] {
	const value = textOf(block.content);
	if (keptKindOf({ ...block }) !== undefined) return [{ type: "verbatim", value }];
	const { language, meta } = block.attrs ?? {};
	return [{ type: "code", lang: stringOf(language) ?? null, meta: stringOf(meta) ?? null, value }];
}

function tableTree(context: BlockContext, block: Block): Content[] {
	const rows = (Array.isArray(block.attrs?.rows) ? block.attrs.rows : []) as Inline[][][];
	const width = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
	if (width === 0) return [];
	const children = rows.map((row): TableRow => {
		const cells = Array.from({ length: width }, (_, index) => inlineTree(context, row[index], true));
		return { type: "tableRow", children: cells.map((cell) => ({ type: "tableCell", children: cell })) };
	});
	return [{ type: "table", children }];
}

function footnoteTree(context: BlockContext, block: Block): Content[] {
	const label = context.footnotes.get(block.id) ?? block.id;
	const children = paragraph(inlineTree(context, block.content));
	return [{ type: "footnoteDefinition", identifier: label, label, children }];
}

/** 체크 상자는 글 앞에만 붙을 수 있어, 글이 없으면 빈칸 하나를 둔다. 읽을 때 다시 뗀다. */
const CHECKBOX_ONLY: Paragraph = { type: "paragraph", children: [{ type: "verbatim", value: "&#x20;" }] };

/** 문단 바로 아래에서 시작할 수 있는지. 1이 아닌 번호와 빈 항목은 문단의 글로 읽히므로, 첫 줄에 이어 놓이는 안쪽까지 본다. */
function canFollowText(node: Content): boolean {
	if (node.type === "blockquote") return node.children[0] === undefined || canFollowText(node.children[0]);
	if (node.type !== "list") return true;
	const first = node.children[0]?.children[0];
	return (!node.ordered || node.start === 1) && first !== undefined && canFollowText(first);
}

/** 문단 바로 아래에 빈 줄 없이 붙여도 되는 목록. */
const isTightList = (node: Content): boolean => node.type === "list" && canFollowText(node);

/** `<br />`만 있는 줄은 빈 줄이 나올 때까지 HTML로 읽힌다. */
const isTightParagraph = (node: Content): boolean =>
	node.type === "paragraph" && !(node.children.length === 1 && node.children[0] === LINE_BREAK);

function listItemTree(context: BlockContext, item: Block, isChecklist: boolean): ListItem {
	const children = blockTree(context, item.children);
	if (isChecklist && children[0]?.type !== "paragraph") children.unshift(CHECKBOX_ONLY);
	const isTight = children.every((child, index) => (index === 0 ? isTightParagraph(child) : isTightList(child)));
	return {
		type: "listItem",
		spread: children.length > 1 && !isTight,
		checked: isChecklist ? item.attrs?.checked === true : null,
		children,
	};
}

function listTree(context: BlockContext, block: Block): Content[] {
	const children = (block.children ?? []).map((item) => listItemTree(context, item, block.type === "checklist"));
	const ordered = block.type === "orderedList";
	const list: List = { type: "list", ordered, spread: children.some(({ spread }) => spread), children };
	if (ordered) list.start = numberOf(block.attrs?.start) ?? 1;
	return children.length === 0 ? [] : [list];
}

/** 커스텀 블록. 글을 담는 블록은 글을 문단 하나로 쓴다. */
function componentTree(context: BlockContext, block: Block): ComponentBlock[] {
	const children = block.children ? blockTree(context, block.children) : paragraph(inlineTree(context, block.content));
	return [{ type: "componentBlock", name: block.type, attrs: block.attrs ?? {}, children }];
}

function headingTree(context: BlockContext, block: Block): Content[] {
	const level = Math.min(Math.max(numberOf(block.attrs?.level) ?? 1, 1), 6);
	const depth = Math.trunc(level) as 1 | 2 | 3 | 4 | 5 | 6;
	return [{ type: "heading", depth, children: inlineTree(context, block.content, true) }];
}

const TREES = new Map<string, (context: BlockContext, block: Block) => Content[]>([
	["paragraph", (context, block) => paragraph(inlineTree(context, block.content))],
	["heading", headingTree],
	["quote", (context, block) => [{ type: "blockquote", children: blockTree(context, block.children) }]],
	["divider", () => [{ type: "thematicBreak" }]],
	["bulletList", listTree],
	["orderedList", listTree],
	["checklist", listTree],
	["codeBlock", (_, block) => codeTree(block)],
	["table", tableTree],
	["footnote", footnoteTree],
	["image", imageTree],
	["file", fileTree],
]);

/** 블록들을 mdast로 바꾼다. Markdown으로 적을 수 없는 빈 문단은 남지 않는다. */
export function blockTree(context: BlockContext, blocks: readonly Block[] | undefined): Content[] {
	return (blocks ?? []).flatMap((block) => (TREES.get(block.type) ?? componentTree)(context, block));
}
