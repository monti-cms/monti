import katex from "katex";
import { createElement, type ReactNode } from "react";

// KaTeX가 만든 마크업을 React 요소로 옮긴다. 아는 태그와 속성만 옮기므로 그 밖의 것은 화면에 들어가지 못한다.

const TAGS = new Set(
	(
		"span svg path line math semantics annotation mrow mi mn mo mtext mspace mstyle mfrac msqrt mroot msub msup msubsup " +
		"mover munder munderover mtable mtr mtd mlabeledtr menclose mpadded mphantom"
	).split(" "),
);

const ATTRIBUTES = new Set(
	(
		"class style aria-hidden xmlns width height viewBox preserveAspectRatio d x1 x2 y1 y2 stroke-width accent accentunder " +
		"columnalign columnlines columnspacing depth display displaystyle encoding fence largeop linebreak linethickness " +
		"lspace mathbackground mathcolor mathsize mathvariant maxsize minsize notation rowlines rowspacing rspace " +
		"scriptlevel separator stretchy valign voffset"
	).split(" "),
);

const RENAMED: Readonly<Record<string, string>> = { class: "className", "stroke-width": "strokeWidth" };
const ENTITIES: Readonly<Record<string, string>> = {
	"&amp;": "&",
	"&lt;": "<",
	"&gt;": ">",
	"&quot;": '"',
	"&#x27;": "'",
};

const plain = (value: string) => value.replace(/&(?:amp|lt|gt|quot|#x27);/g, (each) => ENTITIES[each] ?? each);

/** `height:1em;margin-right:0.2em` 같은 글을 React의 `style`로. */
function styleOf(value: string): Record<string, string> {
	const pairs = value.split(";").flatMap((each) => {
		const at = each.indexOf(":");
		if (at < 0) return [];
		const name = each.slice(0, at).trim();
		return [[name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), each.slice(at + 1).trim()]];
	});
	return Object.fromEntries(pairs);
}

function propsOf(attributes: string): Record<string, unknown> {
	const props: Record<string, unknown> = {};
	for (const [, name = "", raw = ""] of attributes.matchAll(/([\w:-]+)\s*="([^"]*)"/g)) {
		if (!ATTRIBUTES.has(name)) continue;
		const value = plain(raw);
		props[RENAMED[name] ?? name] = name === "style" ? styleOf(value) : value;
	}
	return props;
}

interface Open {
	tag: string;
	props: Record<string, unknown>;
	children: ReactNode[];
}

/** KaTeX의 마크업을 React 요소로. 모르는 태그가 있으면 던진다. */
function nodesOf(markup: string): ReactNode[] {
	const root: Open = { tag: "", props: {}, children: [] };
	const stack = [root];
	const top = () => stack.at(-1) ?? root;
	for (const [, closing, tag = "", attributes = "", alone, text] of markup.matchAll(
		/<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+\s*="[^"]*")*)\s*(\/?)>|([^<]+)/g,
	)) {
		if (text !== undefined) top().children.push(plain(text));
		else if (!closing) {
			if (!TAGS.has(tag)) throw new Error(`모르는 태그: ${tag}`);
			stack.push({ tag, props: propsOf(attributes), children: [] });
		}
		if (text === undefined && (closing || alone)) {
			const done = stack.pop();
			if (done?.tag !== tag) throw new Error(`짝이 맞지 않는 태그: ${tag}`);
			top().children.push(createElement(tag, done.props, ...done.children));
		}
	}
	if (top() !== root) throw new Error("닫지 않은 태그가 있다");
	return root.children;
}

/** 한 수식의 글자 수 상한. */
const MAX_LENGTH = 20_000;

/** 그린 수식이거나, 그리지 못한 까닭. */
export type MathResult = { nodes: ReactNode[]; problem?: undefined } | { nodes?: undefined; problem: string };

/** LaTeX를 그린다. 예외는 던지지 않는다. */
export function renderMath(source: string): MathResult {
	if (source.length > MAX_LENGTH) return { problem: "20,000자를 넘어 그리지 않았어요" };
	try {
		const markup = katex.renderToString(source, {
			displayMode: true,
			throwOnError: true,
			trust: false,
			maxSize: 10,
			maxExpand: 1000,
			output: "htmlAndMathml",
		});
		return { nodes: nodesOf(markup) };
	} catch (error) {
		const detail = error instanceof katex.ParseError ? `: ${error.rawMessage}` : "";
		return { problem: `수식을 읽지 못했어요${detail}` };
	}
}
