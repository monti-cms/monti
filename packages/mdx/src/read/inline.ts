import type { Image, ImageReference, Link, LinkReference, RootContent } from "mdast";
import type { TextDirective } from "mdast-util-directive";
import { isSafeUrl, mediaIdOf } from "../addresses.ts";
import { unescapeLabelCode } from "../label-code.ts";
import { compareMarks, type Inline, type Mark } from "../marks.ts";
import { isHtmlName } from "../names.ts";
import type { KeptBlock } from "../types.ts";
import { footnoteId, type ReadContext } from "./context.ts";
import { type Element, type Item, pairTags } from "./tags.ts";

/** 인라인을 읽은 결과. `unread`가 있으면 옮길 수 없는 것이 들어 있어 감싼 블록을 원문으로 보존해야 한다. */
export interface InlineResult {
	content: Inline[];
	unread?: KeptBlock["kind"];
}

const MARK_OF_NODE = new Map<string, string>([
	["strong", "bold"],
	["emphasis", "italic"],
	["delete", "strike"],
	["u", "underline"],
	["sup", "sup"],
	["sub", "sub"],
]);

export const LINE_BREAK = /^<br\s*\/?>$/;

const withMark = (marks: readonly Mark[], mark: Mark): Mark[] =>
	[...marks.filter(({ type }) => type !== mark.type), mark].sort(compareMarks);

/** 옮길 수 없는 것이 모두 HTML일 때만 HTML 원문이다. */
export function markUnread(result: InlineResult, kind: KeptBlock["kind"] | undefined): void {
	if (kind !== undefined && result.unread !== "mdx") result.unread = kind;
}

/** 글을 더한다. 앞 글과 마크가 같으면 이어 붙인다. */
function pushText(result: InlineResult, text: string, marks: readonly Mark[]): void {
	if (text === "") return;
	const last = result.content.at(-1);
	if (last?.type === "text" && JSON.stringify(last.marks ?? []) === JSON.stringify(marks)) {
		result.content[result.content.length - 1] = { ...last, text: last.text + text };
		return;
	}
	result.content.push(marks.length > 0 ? { type: "text", text, marks: [...marks] } : { type: "text", text });
}

/** 링크나 이미지의 주소. 참조(`[글][docs]`)는 정의에서 찾는다. */
export function targetOf(
	context: ReadContext,
	node: Link | LinkReference | Image | ImageReference,
): { url: string; title?: string | null } {
	return "url" in node ? node : (context.links.get(node.identifier) ?? { url: "" });
}

/** 안쪽 글에 마크를 더한다. 위험한 주소의 링크는, 등록한 정의로 적은 것이라도 글만 남긴다. */
function adopt(marks: readonly Mark[], mark: Mark, result: InlineResult): readonly Mark[] {
	const { type, href } = mark;
	if (type !== "link" || href === undefined) return withMark(marks, mark);
	if (typeof href !== "string" || mediaIdOf(href) !== undefined) markUnread(result, "mdx");
	return typeof href === "string" && isSafeUrl(href) ? withMark(marks, mark) : marks;
}

function readLink(context: ReadContext, node: Link | LinkReference, marks: readonly Mark[], result: InlineResult) {
	const mark = { type: "link", href: targetOf(context, node).url };
	readItems(context, pairTags(node.children), adopt(marks, mark, result), result);
}

function readImage(context: ReadContext, node: Image | ImageReference, marks: readonly Mark[], result: InlineResult) {
	const { url } = targetOf(context, node);
	if (mediaIdOf(url) !== undefined || isSafeUrl(url)) markUnread(result, "mdx");
	pushText(result, node.alt ?? "", marks);
}

function readElement(context: ReadContext, element: Element, marks: readonly Mark[], result: InlineResult): void {
	const { name, attrs, isDynamic } = element.tag;
	const builtIn = MARK_OF_NODE.get(name);
	const custom = context.markTags.get(name);
	const readable = custom && !isDynamic && !("type" in attrs) ? { type: custom.type, ...attrs } : undefined;
	const mark = builtIn ? { type: builtIn } : readable;
	if (mark) readItems(context, element.children, adopt(marks, mark, result), result);
	else markUnread(result, isHtmlName(name) ? "html" : "mdx");
}

function readDirective(context: ReadContext, node: TextDirective, marks: readonly Mark[], result: InlineResult) {
	const attributes = node.attributes ?? {};
	if (!context.marks.has(node.name) || node.children.length === 0 || "type" in attributes) {
		markUnread(result, "mdx");
		return;
	}
	const inside = adopt(marks, { type: node.name, ...attributes }, result);
	readItems({ ...context, isLabel: true }, pairTags(node.children), inside, result);
}

function readHtml(value: string, result: InlineResult): void {
	if (LINE_BREAK.test(value)) result.content.push({ type: "hardBreak" });
	else markUnread(result, "html");
}

function readItem(context: ReadContext, item: Item, marks: readonly Mark[], result: InlineResult): void {
	switch (item.type) {
		case "text":
			// 줄만 바꾼 곳은 Markdown에서 띄어쓰기다.
			pushText(result, item.value.replace(/\n/g, " "), marks);
			return;
		case "inlineCode":
			pushText(result, context.isLabel ? unescapeLabelCode(item.value) : item.value, withMark(marks, { type: "code" }));
			return;
		case "strong":
		case "emphasis":
		case "delete": {
			const mark = { type: MARK_OF_NODE.get(item.type) ?? item.type };
			readItems(context, pairTags(item.children), withMark(marks, mark), result);
			return;
		}
		case "break":
			result.content.push({ type: "hardBreak" });
			return;
		case "footnoteReference":
			result.content.push({ type: "footnoteRef", id: footnoteId(context, item.identifier) });
			return;
		default:
			readSpecial(context, item, marks, result);
			return;
	}
}

function readSpecial(context: ReadContext, item: Item, marks: readonly Mark[], result: InlineResult): void {
	switch (item.type) {
		case "link":
		case "linkReference":
			readLink(context, item, marks, result);
			return;
		case "image":
		case "imageReference":
			readImage(context, item, marks, result);
			return;
		case "element":
			readElement(context, item, marks, result);
			return;
		case "textDirective":
			readDirective(context, item, marks, result);
			return;
		case "html":
			readHtml(item.value, result);
			return;
		case "jsxTag":
			markUnread(result, isHtmlName(item.tag.name) ? "html" : "mdx");
			return;
		default:
			markUnread(result, "mdx");
			return;
	}
}

function readItems(context: ReadContext, items: readonly Item[], marks: readonly Mark[], result: InlineResult): void {
	for (const item of items) readItem(context, item, marks, result);
}

export function readInlines(context: ReadContext, items: readonly Item[]): InlineResult {
	const result: InlineResult = { content: [] };
	readItems(context, items, [], result);
	return result;
}

/** 노드들의 인라인. 이미 요소로 묶지 않은 mdast 자식에 쓴다. */
export function readChildren(context: ReadContext, nodes: readonly RootContent[]): InlineResult {
	return readInlines(context, pairTags(nodes));
}
