import { parse, postprocess, preprocess } from "micromark";
import type { Event, Token, TokenType } from "micromark-util-types";
import { markdownExtensions } from "../../read/extensions.ts";

/** 원문 조각의 쓰임새. 모양은 `@monti-cms/ui`의 `MarkdownSourcePart`가 정한다. */
type PartKind =
	| "mark"
	| "heading1"
	| "heading2"
	| "heading3"
	| "heading4"
	| "strong"
	| "emphasis"
	| "strike"
	| "link"
	| "quote"
	| "code"
	| "codeBlock"
	| "tag";

/** 쓰임새가 있는 원문 조각. `start`는 원문에서의 자리다. */
interface SourcePart {
	kind: PartKind;
	start: number;
	children: SourceNode[];
}

export type SourceNode = string | SourcePart;

/** 토큰의 이름 → 쓰임새. GFM 확장의 토큰은 `TokenType`에 모두 들어 있지 않아 글자로 적는다. */
const KINDS: Partial<Record<string, PartKind>> = {
	atxHeadingSequence: "mark",
	setextHeadingLine: "mark",
	strongSequence: "mark",
	strongText: "strong",
	emphasisSequence: "mark",
	emphasisText: "emphasis",
	strikethroughSequence: "mark",
	strikethroughText: "strike",
	blockQuote: "quote",
	blockQuotePrefix: "mark",
	listItemPrefix: "mark",
	taskListCheck: "mark",
	labelMarker: "mark",
	labelImageMarker: "mark",
	resource: "mark",
	reference: "mark",
	definition: "mark",
	autolinkMarker: "mark",
	autolinkProtocol: "link",
	autolinkEmail: "link",
	literalAutolink: "link",
	gfmFootnoteCall: "mark",
	gfmFootnoteDefinitionLabel: "mark",
	definitionMarker: "mark",
	codeText: "code",
	codeTextSequence: "mark",
	codeFenced: "codeBlock",
	codeFencedFence: "mark",
	tableCellDivider: "mark",
	tableDelimiterRow: "mark",
	thematicBreak: "mark",
	escapeMarker: "mark",
	characterReference: "mark",
	hardBreakEscape: "mark",
	mdxJsxFlowTag: "tag",
	mdxJsxTextTag: "tag",
	htmlFlow: "tag",
	htmlText: "tag",
	directiveContainerFence: "tag",
	directiveLeaf: "tag",
	directiveTextMarker: "tag",
	directiveTextName: "tag",
	directiveTextLabelMarker: "tag",
	directiveTextAttributes: "tag",
	mdxFlowExpression: "codeBlock",
	mdxTextExpression: "codeBlock",
	mdxjsEsm: "codeBlock",
};

const HEADINGS = ["heading1", "heading2", "heading3", "heading4"] as const;

const startOf = ({ start }: Token): number => start.offset;

/** 토큰의 쓰임새. 제목의 단계와, 그림의 설명이 아닌 링크의 라벨은 토큰의 이름만으로 알 수 없다. */
function kindOf(token: Token, source: string, group: TokenType | undefined): PartKind | undefined {
	const { type, end } = token;
	if (type === "atxHeading") {
		const level = source.slice(startOf(token), end.offset).search(/[^#]|$/);
		return HEADINGS[Math.min(level, HEADINGS.length) - 1];
	}
	if (type === "setextHeading") return source.charAt(end.offset - 1) === "=" ? "heading1" : "heading2";
	if (type === "labelText") return group === "link" ? "link" : undefined;
	return KINDS[type];
}

function eventsOf(source: string): Event[] {
	const { document } = parse({ extensions: markdownExtensions(true) });
	return postprocess(document().write(preprocess()(source, undefined, true)));
}

/** 토큰의 짜임대로 원문을 나눈다. 글자는 늘 원문에서 차례로 잘라 넣으므로 이어 붙이면 원문 그대로다. */
function nest(source: string): SourceNode[] {
	const root: SourceNode[] = [];
	// 열린 토큰들. 쓰임새가 없는 토큰은 바깥 칸에 글자를 그대로 넣는다.
	const open: { type: TokenType; into: SourceNode[] }[] = [];
	let into = root;
	let cursor = 0;
	const advance = (offset: number) => {
		if (offset > cursor) into.push(source.slice(cursor, offset));
		cursor = Math.max(cursor, offset);
	};
	for (const [side, token] of eventsOf(source)) {
		// 줄바꿈 토큰의 끝은 다음 줄의 인용 기호까지 넘어가 있어, 뒤따르는 기호가 제 글자를 잃는다.
		if (token.type.startsWith("lineEnding")) continue;
		if (side === "exit") {
			advance(token.end.offset);
			into = open.pop()?.into ?? root;
			continue;
		}
		advance(startOf(token));
		// 라벨의 글은 `link > label > labelText`로 놓인다.
		const kind = kindOf(token, source, open.at(-2)?.type);
		open.push({ type: token.type, into });
		// 빈 라벨(`[](주소)`)처럼 글자가 없는 토큰은 그릴 것이 없다.
		if (!kind || token.end.offset === startOf(token)) continue;
		const part: SourcePart = { kind, start: startOf(token), children: [] };
		into.push(part);
		into = part.children;
	}
	advance(source.length);
	return root;
}

/** 원문을 쓰임새별 조각으로 나눈다. 문법으로 읽지 못하는 원문은 통째로 한 조각이다. */
export function sourceParts(source: string): SourceNode[] {
	try {
		return nest(source);
	} catch {
		return [source];
	}
}
