import type { PhrasingContent } from "mdast";
import { isSafeUrl } from "../addresses.ts";
import { compareMarks, type Inline, type Mark } from "../marks.ts";
import { componentName } from "../names.ts";
import type { MdxSyntax } from "../types.ts";
import { isDirectiveName, writeAttributes } from "./attributes.ts";

export interface InlineContext {
	syntax: MdxSyntax;
	/** 각주 블록의 `id` → 문서에 적는 이름. */
	footnotes: ReadonlyMap<string, string>;
}

interface Piece {
	node: Inline;
	/** `node`를 감쌀 마크. 바깥 것부터다. */
	marks: Mark[];
}

const HTML_TAGS = new Map([
	["underline", "u"],
	["sup", "sup"],
	["sub", "sub"],
]);

/** 마크를 감싸는 순서. 바깥 것부터이고, `custom` 안에서는 이름순이다. */
const NESTING = ["link", "custom", "underline", "sup", "sub", "bold", "italic", "strike", "code"];

export const LINE_BREAK: PhrasingContent = { type: "verbatim", value: "<br />" };

function rankOf({ type }: Mark): number {
	const rank = NESTING.indexOf(type);
	return rank === -1 ? NESTING.indexOf("custom") : rank;
}

/** 안전하지 않은 주소의 링크는 다시 읽을 때처럼 글만 남긴다. */
function marksOf(node: Inline): Mark[] {
	if (node.type !== "text") return [];
	return (node.marks ?? [])
		.filter(({ type, href }) => type !== "link" || (typeof href === "string" && isSafeUrl(href)))
		.sort((a, b) => rankOf(a) - rankOf(b) || compareMarks(a, b));
}

/** 지시자의 `[…]`는 코드 안의 대괄호도 짝으로 센다. */
function hasBracketInCode(nodes: readonly PhrasingContent[]): boolean {
	return nodes.some(
		(node) =>
			(node.type === "inlineCode" && /[[\]]/.test(node.value)) ||
			("children" in node && hasBracketInCode(node.children)),
	);
}

function customMark({ type, ...attrs }: Mark, syntax: MdxSyntax, children: PhrasingContent[]): PhrasingContent {
	if (syntax === "directive" && isDirectiveName(type) && !hasBracketInCode(children)) {
		const attributes = writeAttributes(attrs, "directive");
		return { type: "wrapped", open: `:${type}[`, close: attributes === "" ? "]" : `]{${attributes}}`, children };
	}
	const name = componentName(type);
	const attributes = writeAttributes(attrs, "jsx");
	return { type: "wrapped", open: `<${name}${attributes && ` ${attributes}`}>`, close: `</${name}>`, children };
}

function wrap(mark: Mark, syntax: MdxSyntax, children: PhrasingContent[]): PhrasingContent {
	const tag = HTML_TAGS.get(mark.type);
	if (tag) return { type: "wrapped", open: `<${tag}>`, close: `</${tag}>`, children };
	switch (mark.type) {
		case "link":
			return { type: "link", url: String(mark.href), children };
		case "bold":
			return { type: "strong", children };
		case "italic":
			return { type: "emphasis", children };
		case "strike":
			return { type: "delete", children };
		default:
			return customMark(mark, syntax, children);
	}
}

/** 줄바꿈 글자는 Markdown에서 띄어쓰기와 같다. */
const oneLine = (text: string): string => text.replace(/\r\n?|\n/g, " ");

function leaf({ footnotes }: InlineContext, { node, marks }: Piece): PhrasingContent {
	if (node.type === "hardBreak") return { type: "break" };
	if (node.type === "footnoteRef") {
		const label = footnotes.get(node.id) ?? node.id;
		return { type: "footnoteReference", identifier: label, label };
	}
	return { type: marks.length > 0 ? "inlineCode" : "text", value: oneLine(node.text) };
}

/** 빈 글을 빼고, 마크가 같은 이웃한 글을 하나로 잇는다. */
function piecesOf(content: readonly Inline[]): Piece[] {
	const pieces: Piece[] = [];
	for (const node of content) {
		if (node.type === "text" && node.text === "") continue;
		const marks = marksOf(node);
		const last = pieces.at(-1);
		if (node.type === "text" && last?.node.type === "text" && JSON.stringify(last.marks) === JSON.stringify(marks)) {
			last.node = { ...last.node, text: last.node.text + node.text };
		} else {
			pieces.push({ node, marks });
		}
	}
	return pieces;
}

/** 이웃한 조각들이 가장 바깥 마크를 함께 쓰면 한 번만 감싼다. */
function nest(context: InlineContext, pieces: readonly Piece[]): PhrasingContent[] {
	const nodes: PhrasingContent[] = [];
	for (let start = 0; start < pieces.length; ) {
		const piece = pieces[start] as Piece;
		const [mark] = piece.marks;
		let end = start + 1;
		if (!mark || mark.type === "code") {
			nodes.push(leaf(context, piece));
		} else {
			const same = JSON.stringify(mark);
			while (end < pieces.length && JSON.stringify(pieces[end]?.marks[0]) === same) end += 1;
			const inside = pieces.slice(start, end).map(({ node, marks }) => ({ node, marks: marks.slice(1) }));
			// 각주 참조에 바로 이은 `:`은 각주의 정의로 읽힌다.
			const syntax = nodes.at(-1)?.type === "footnoteReference" ? "jsx" : context.syntax;
			nodes.push(wrap(mark, syntax, nest(context, inside)));
		}
		start = end;
	}
	return nodes;
}

/** 인라인을 mdast로 바꾼다. 한 줄로 써야 하는 곳(제목 · 표)과 맨 끝의 줄바꿈은 `<br />`로 쓴다. */
export function inlineTree(
	context: InlineContext,
	content: readonly Inline[] | undefined,
	isOneLine = false,
): PhrasingContent[] {
	const nodes = nest(context, piecesOf(content ?? []));
	return nodes.map((node, index) =>
		node.type === "break" && (isOneLine || index === nodes.length - 1) ? LINE_BREAK : node,
	);
}
