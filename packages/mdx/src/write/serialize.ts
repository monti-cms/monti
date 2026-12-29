import type { Parents, Root, ThematicBreak } from "mdast";
import { directiveToMarkdown } from "mdast-util-directive";
import { gfmToMarkdown } from "mdast-util-gfm";
import { type Info, type Options, type State, toMarkdown, type Unsafe } from "mdast-util-to-markdown";
import { componentName } from "../names.ts";
import type { MdxSyntax } from "../types.ts";
import { isDirectiveName, writeAttributes } from "./attributes.ts";
import type { ComponentBlock, Verbatim, Wrapped } from "./nodes.ts";

/** 주소에는 인라인 문법이 없어, `media:` 뒤에 글자가 와도 지시자로 읽히지 않는다. */
const NOT_ADDRESS: Unsafe["notInConstruct"] = ["destinationLiteral", "destinationRaw"];

/** MDX가 글을 문법으로 읽지 않게 더 이스케이프하는 자리. */
const PATTERNS: Unsafe[] = [
	...(directiveToMarkdown().unsafe ?? []),
	{ character: "<", inConstruct: "phrasing" },
	{ character: "{", inConstruct: "phrasing" },
	{ character: ":", after: ":", inConstruct: "phrasing" },
	// 지시자 문법은 이모지와 탭도 이름의 첫 글자로 센다.
	{
		character: ":",
		after: "[^\\s\\p{P}\\p{S}]|\\t|[\\u{10000}-\\u{10FFFF}]",
		inConstruct: "phrasing",
		unicode: true,
	},
	// `[^이름]:`은 줄 맨 앞에서 각주의 정의다.
	{ beforeNode: "footnoteReference", character: ":", inConstruct: "phrasing" },
	{ character: "]", inConstruct: "textDirectiveLabel" },
	// 링크 안의 지시자는 링크 안이라도 주소를 다시 링크로 읽는다.
	{ character: "@", inConstruct: "textDirectiveLabel" },
	{ character: ".", before: "[Ww]", inConstruct: "textDirectiveLabel" },
	{ character: ":", after: "\\/", inConstruct: "textDirectiveLabel" },
	{ afterNode: "wrapped", character: ":", inConstruct: "phrasing" },
	// 표 칸의 앞뒤 빈칸은 칸을 띄운 것으로 읽힌다.
	{ character: " ", after: "\\|", inConstruct: "tableCell" },
	{ character: " ", before: "\\|", inConstruct: "tableCell" },
	{ character: "\t", after: "\\|", inConstruct: "tableCell" },
	{ character: "\t", before: "\\|", inConstruct: "tableCell" },
	{ atBreak: true, character: "i", after: "mport\\s*(?:[\"'{*]|[^\\s]+\\s*(?:,|from\\s*[\"']))" },
	{ atBreak: true, character: "e", after: "xport\\s*(?:[{*]|(?:default|const|let|var|function|async|class)\\s)" },
];

const UNSAFE = PATTERNS.map((pattern): Unsafe => {
	const isColon = pattern.character === ":" && !pattern.atBreak;
	return isColon ? { ...pattern, notInConstruct: NOT_ADDRESS } : pattern;
});

function verbatim({ value }: Verbatim): string {
	return value;
}

function peekVerbatim({ value }: Verbatim): string {
	return value.charAt(0);
}

function wrapped(node: Wrapped, _parent: unknown, state: State, info: Info): string {
	const tracker = state.createTracker(info);
	// 지시자의 `[…]` 안에서는 대괄호도 이스케이프한다.
	const exit = state.enter(node.open.endsWith("[") ? "textDirectiveLabel" : "phrasing");
	const open = tracker.move(node.open);
	const inside = state.containerPhrasing(node, { ...tracker.current(), before: node.open, after: node.close });
	exit();
	// 빈칸만 감싼 태그는 태그만 있는 줄이 되어 블록으로 읽힌다.
	const visible = inside.trim() === "" ? inside.replace(/\s/g, (space) => `&#${space.charCodeAt(0)};`) : inside;
	return open + tracker.move(visible) + tracker.move(node.close);
}

function peekWrapped({ open }: Wrapped): string {
	return open.charAt(0);
}

/** 안쪽의 어떤 콜론보다도 긴 울타리. 짧으면 안쪽 줄에서 먼저 닫힌다. */
function fenceFor(inside: string): string {
	const longest = (inside.match(/:{3,}/g) ?? []).reduce((most, { length }) => Math.max(most, length), 2);
	return ":".repeat(longest + 1);
}

function writeComponent(syntax: MdxSyntax, node: ComponentBlock, state: State, info: Info): string {
	const inside = state.containerFlow(node, info);
	if (syntax === "directive" && isDirectiveName(node.name)) {
		const attributes = writeAttributes(node.attrs, "directive");
		const head = `${node.name}${attributes && `{${attributes}}`}`;
		if (inside === "") return `::${head}`;
		const fence = fenceFor(inside);
		return `${fence}${head}\n${inside}\n${fence}`;
	}
	const name = componentName(node.name);
	const attributes = writeAttributes(node.attrs, "jsx");
	const head = `<${name}${attributes && ` ${attributes}`}`;
	// 안쪽 블록이 태그와 붙어 한 문단으로 읽히지 않게 빈 줄로 뗀다.
	return inside === "" ? `${head} />` : `${head}>\n\n${inside}\n\n</${name}>`;
}

/** 목록 기호와 이어져 구분선 하나로 읽히지 않게, 목록 항목 안에서는 기호로 쓰지 않는 글자로 긋는다. */
const thematicBreak = (_node: ThematicBreak, parent: Parents | undefined): string =>
	// `---`는 문서 맨 앞에서 프런트매터로 읽힌다.
	parent?.type === "listItem" ? "___" : "***";

function optionsFor(syntax: MdxSyntax): Options {
	const componentBlock = (node: ComponentBlock, _parent: unknown, state: State, info: Info) =>
		writeComponent(syntax, node, state, info);
	return {
		bullet: "-",
		listItemIndent: "one",
		resourceLink: true,
		extensions: [gfmToMarkdown({ tablePipeAlign: false })],
		unsafe: UNSAFE,
		handlers: {
			verbatim: Object.assign(verbatim, { peek: peekVerbatim }),
			wrapped: Object.assign(wrapped, { peek: peekWrapped }),
			componentBlock,
			thematicBreak,
		},
	};
}

/** 쓰기 트리를 MDX 문자열로 쓴다. */
export function serialize(tree: Root, syntax: MdxSyntax): string {
	return toMarkdown(tree, optionsFor(syntax));
}
