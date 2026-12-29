import type { BlockDefinition } from "@monti-cms/core";
import type { Blockquote, List, ListItem } from "mdast";
import type { ContainerDirective, LeafDirective } from "mdast-util-directive";
import { MAX_BLOCK_DEPTH } from "../constants.ts";
import { InputError } from "../input-error.ts";
import { isHtmlName } from "../names.ts";
import type { Value } from "../values.ts";
import { FILE_TAG, FILE_TYPE, type Place, type ReadContext, sourceAt } from "./context.ts";
import { type Draft, keptDraft } from "./draft.ts";
import { LINE_BREAK, readInlines } from "./inline.ts";
import { type LeafResult, readCode, readFootnote, readHeading, readTable } from "./leaf-blocks.ts";
import { paragraphDraft, readDefined, readFile, splitParagraph } from "./paragraph.ts";
import { type Span, spanOf } from "./parse.ts";
import { type Element, type Item, isBlankItem, itemSpan, pairTags } from "./tags.ts";

/** 커스텀 블록이나 `file`로 읽을 JSX 요소 · 지시자. */
interface Component {
	/** 내장 `file`의 자리인지. */
	isFile: boolean;
	definition: BlockDefinition | undefined;
	attrs: Value;
	items: readonly Item[];
	/** `items`가 블록이 아니라 문단 안의 인라인인지. */
	isInline: boolean;
}

const deeper = (place: Place): Place => ({ ...place, depth: place.depth + 1 });

function assertDepth({ depth }: Place): void {
	if (depth > MAX_BLOCK_DEPTH) throw new InputError(`본문은 ${MAX_BLOCK_DEPTH}단계보다 깊이 중첩할 수 없다`);
}

/** 읽지 못한 블록은 원문으로 보존한다. */
function orKept(context: ReadContext, result: LeafResult, span: Span, place: Place): Draft {
	return typeof result === "string" ? keptDraft(result, sourceAt(context, span, place)) : result;
}

/** 허용 목록에 없는 자식이 있으면 부모를 통째로 보존해야 한다. */
function accepts(definition: BlockDefinition | undefined, children: readonly Draft[]): boolean {
	const allowed = definition?.children;
	return !allowed || children.every(({ type }) => allowed.includes(type));
}

/** 문단에 컴포넌트나 표현식만 있으면 문단이 아니라 그 하나하나가 블록이다(`<Callout>글</Callout>`). */
function isStandalone(context: ReadContext, item: Item): boolean {
	if (item.type === "mdxSource") return true;
	if (item.type !== "element" && item.type !== "jsxTag") return false;
	return !isHtmlName(item.tag.name) && !context.markTags.has(item.tag.name);
}

function readParagraph(context: ReadContext, items: readonly Item[], span: Span, place: Place): Draft[] {
	const filled = items.filter((item) => !isBlankItem(item));
	if (filled.length > 0 && filled.every((item) => isStandalone(context, item))) {
		return filled.flatMap((item) => readSpecial(context, item, place));
	}
	const { drafts, unread } = splitParagraph(context, items);
	return unread ? [orKept(context, unread, span, place)] : drafts;
}

function readQuote(context: ReadContext, node: Blockquote, place: Place): LeafResult {
	const unindent = (line: string) => place.unindent(line).replace(/^ {0,3}> ?/, "");
	const column = node.children[0]?.position?.start.column ?? place.column;
	const inside: Place = { depth: place.depth + 1, column, unindent };
	const children = readBlocks(context, pairTags(node.children), inside);
	return accepts(context.blocks.get("quote"), children) ? { type: "quote", children } : "mdx";
}

/** `toMdx`가 글 없는 체크 항목에 쓰는 빈칸 하나는 글이 아니다. */
function isPlaceholder({ type, content }: Draft): boolean {
	const [only, ...rest] = content ?? [];
	return type === "paragraph" && rest.length === 0 && only?.type === "text" && !only.marks && only.text === " ";
}

/** 목록 표시와 뒤따르는 빈칸의 너비. 안쪽 줄은 이만큼 들여 쓴다. */
function markerWidth(context: ReadContext, node: ListItem): number {
	const [, marker = "", gap = ""] = /^([-*+]|\d+[.)])([ \t]*)/.exec(context.source.slice(spanOf(node).start)) ?? [];
	return marker.length + (gap.length > 4 ? 1 : Math.max(gap.length, 1));
}

function readListItem(context: ReadContext, node: ListItem, isChecklist: boolean, place: Place): Draft | undefined {
	const column = (node.position?.start.column ?? place.column) + markerWidth(context, node);
	const indent = new RegExp(`^\\s{0,${Math.max(column - place.column, 0)}}`);
	const unindent = (line: string) => place.unindent(line).replace(indent, "");
	const inside: Place = { depth: place.depth + 1, column, unindent };
	assertDepth(inside);
	const blocks = readBlocks(context, pairTags(node.children), inside);
	const isEmpty = blocks[0] === undefined || (isChecklist && isPlaceholder(blocks[0]));
	const children = isEmpty ? [paragraphDraft([]), ...blocks.slice(1)] : blocks;
	const attrs = isChecklist ? { attrs: { checked: node.checked === true } } : {};
	return accepts(context.blocks.get("listItem"), children) ? { type: "listItem", ...attrs, children } : undefined;
}

/** 항목 하나라도 정의에 맞지 않으면 목록을 통째로 보존한다. 목록 안에는 원문을 담을 블록을 둘 수 없다. */
function readList(context: ReadContext, node: List, place: Place): LeafResult {
	const isChecklist = node.children.some(({ checked }) => typeof checked === "boolean");
	const items = node.children.map((item) => readListItem(context, item, isChecklist, deeper(place)));
	const children = items.filter((item) => item !== undefined);
	const type = isChecklist ? "checklist" : node.ordered ? "orderedList" : "bulletList";
	if (children.length < items.length || !accepts(context.blocks.get(type), children)) return "mdx";
	if (type !== "orderedList") return { type, children };
	const attrs = typeof node.start === "number" && node.start !== 1 ? { start: node.start } : {};
	return { type, attrs, children };
}

/** 블록 자리의 자식이 문단 하나뿐이면 그 문단의 인라인. */
function inlineItems(items: readonly Item[]): Item[] | undefined {
	const [first, second] = items;
	if (!first) return [];
	if (second) return undefined;
	if (first.type === "html" && LINE_BREAK.test(first.value)) return [first];
	return first.type === "paragraph" ? pairTags(first.children) : undefined;
}

/** 정의의 `holds`대로 읽은 자식. 정의에 맞지 않으면 `undefined`다. */
function readHeld(
	context: ReadContext,
	definition: BlockDefinition,
	{ items, isInline }: Component,
	place: Place,
): Pick<Draft, "content" | "children"> | undefined {
	const filled = isInline && items.every(isBlankItem) ? [] : items;
	if (definition.holds === "nothing") return filled.length === 0 ? {} : undefined;
	if (definition.holds === "text") {
		const inline = isInline ? filled : inlineItems(filled);
		const result = inline && readInlines(context, inline);
		return !result || result.unread ? undefined : { content: result.content };
	}
	const [first, last] = [filled[0], filled.at(-1)];
	if (!first || !last) return { children: [] };
	const span = { start: itemSpan(first).start, end: itemSpan(last).end };
	const inside = deeper(place);
	assertDepth(inside);
	const children = isInline ? readParagraph(context, filled, span, inside) : readBlocks(context, filled, inside);
	return accepts(definition, children) ? { children } : undefined;
}

/** `url`이 문자열이고 자식이 없을 때만 내장 파일이다. 잃을 속성이 있어도 원문을 보존한다. */
function readFileComponent({ attrs, items }: Component): Draft[] | undefined {
	const { url, label, ...rest } = attrs;
	if (typeof url !== "string" || !items.every(isBlankItem) || Object.keys(rest).length > 0) return undefined;
	return label === undefined || typeof label === "string" ? readFile(url, label) : undefined;
}

function readComponent(context: ReadContext, component: Component, span: Span, place: Place): Draft[] {
	const { definition, attrs, isFile } = component;
	if (isFile) return readFileComponent(component) ?? [orKept(context, "mdx", span, place)];
	const held = definition && readHeld(context, definition, component, place);
	const drafts = held && readDefined({ type: definition.type, attrs, ...held });
	return drafts ?? [orKept(context, "mdx", span, place)];
}

function readElement(context: ReadContext, element: Element, place: Place): Draft[] {
	const { name, attrs, isDynamic } = element.tag;
	const definition = isDynamic ? undefined : context.blockTags.get(name);
	const component = { definition, attrs, items: element.children, isInline: !element.isBlock };
	return readComponent(context, { ...component, isFile: name === FILE_TAG && !isDynamic }, element, place);
}

function readDirective(context: ReadContext, node: ContainerDirective | LeafDirective, place: Place): Draft[] {
	const isLeaf = node.type === "leafDirective";
	const [first] = node.children;
	// 컨테이너의 `[이름표]`를 담을 자리가 블록에 없다.
	const hasLabel = first?.type === "paragraph" && first.data?.directiveLabel === true;
	const component: Component = {
		isFile: isLeaf && node.name === FILE_TYPE,
		definition: hasLabel ? undefined : context.blocks.get(node.name),
		attrs: { ...node.attributes },
		items: pairTags(node.children),
		isInline: isLeaf,
	};
	return readComponent(isLeaf ? { ...context, isLabel: true } : context, component, itemSpan(node), place);
}

/** JSX 요소 · 지시자와, 그대로는 옮길 수 없는 원문. */
function readSpecial(context: ReadContext, item: Item, place: Place): Draft[] {
	switch (item.type) {
		case "element":
			return readElement(context, item, place);
		case "containerDirective":
		case "leafDirective":
			return readDirective(context, item, place);
		case "definition":
			return [];
		case "html":
			if (LINE_BREAK.test(item.value)) return [paragraphDraft([{ type: "hardBreak" }])];
			return [orKept(context, "html", itemSpan(item), place)];
		default:
			return [orKept(context, "mdx", itemSpan(item), place)];
	}
}

function readLeaf(context: ReadContext, item: Item, place: Place): LeafResult | undefined {
	switch (item.type) {
		case "heading":
			return readHeading(context, item);
		case "thematicBreak":
			return { type: "divider" };
		case "code":
			return readCode(item);
		case "table":
			return readTable(context, item);
		case "footnoteDefinition":
			return readFootnote(context, item);
		case "blockquote":
			return readQuote(context, item, place);
		case "list":
			return readList(context, item, place);
		default:
			return undefined;
	}
}

/** 같은 자리에 놓인 노드들을 블록으로 읽는다. */
export function readBlocks(context: ReadContext, items: readonly Item[], place: Place): Draft[] {
	return items.flatMap((item) => {
		assertDepth(place);
		if (item.type === "paragraph") return readParagraph(context, pairTags(item.children), itemSpan(item), place);
		const leaf = readLeaf(context, item, place);
		return leaf ? [orKept(context, leaf, itemSpan(item), place)] : readSpecial(context, item, place);
	});
}
