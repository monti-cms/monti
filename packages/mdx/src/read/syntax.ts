import { autolink, htmlFlow, htmlText } from "micromark-core-commonmark";
import { mdxExpression } from "micromark-extension-mdx-expression";
import { mdxJsx } from "micromark-extension-mdx-jsx";
import type { Code, Construct, Effects, Extension, State, TokenizeContext } from "micromark-util-types";
import { characterOf, type LineBlock, lineBlock } from "./line-block.ts";

declare module "micromark-util-types" {
	interface TokenTypeMap {
		mdxjsEsm: "mdxjsEsm";
		mdxjsEsmData: "mdxjsEsmData";
	}
}

// MDX 모드의 문법. `micromark-extension-mdxjs`와 다른 점은 둘이다: 소문자 태그와 주석은 JSX가 아니라 CommonMark의 HTML로 읽어
// 보존한 원문이 어떤 모양이든 다시 읽히고, 표현식은 JavaScript로 해석하지 않고 중괄호의 짝만 본다.

const LESS_THAN = 60;
const LEFT_BRACE = 123;
const LETTER_E = 101;
const LETTER_I = 105;

/** 태그의 종류를 알아보려고 미리 읽는 길이. */
const OPENING_LENGTH = 32;

const HTML = /^<(?:[!?]|\/?[a-z])/;
/** 빈 줄이 아니라 제 끝 표시에서 끝나는 HTML 블록. */
const RAW_HTML = /^<(?:[!?]|(?:script|pre|style|textarea)(?:[\s>]|$))/;
/** 소문자 하나로 된 이름(`div`)은 HTML이고, 점이나 쌍점이 든 이름(`motion.div`)은 컴포넌트다. */
const JSX = /^<\/?(?![a-z][\w-]*(?:[^\w.:-]|$))[\p{ID_Start}$_>]/u;

const COMPONENT_TAG = /<(\/?)[\p{Lu}$_][^<>]*?(\/?)>/gu;
const COMPONENT_CLOSING = /^\s*<\/[\p{Lu}$_]/u;

const ESM =
	/^(?:import\s*(?:["'{*]|[\p{ID_Start}$_][\p{ID_Continue}$]*\s*(?:,|from\s*["']))|export\s*(?:[{*]|(?:default|const|let|var|function|async|class)\s))/u;

/** 다음 글자들이 `pattern`에 맞는지 미리 본다. */
function opening(pattern: RegExp): Construct {
	function tokenize(this: TokenizeContext, effects: Effects, ok: State, nok: State): State {
		let text = "";
		return start;

		function start(code: Code): State | undefined {
			effects.enter("data");
			return inside(code);
		}
		function inside(code: Code): State | undefined {
			if (code === null || code < -2 || text.length === OPENING_LENGTH) {
				effects.exit("data");
				return pattern.test(text) ? ok(code) : nok(code);
			}
			text += characterOf(code);
			effects.consume(code);
			return inside;
		}
	}
	return { tokenize, partial: true };
}

/** `pattern`으로 시작할 때만 `construct`를 시도한다. 기본 구문을 끄는 이름과 겹치지 않게 이름을 새로 붙인다. */
function guarded(construct: Construct, pattern: RegExp): Construct {
	function tokenize(this: TokenizeContext, effects: Effects, ok: State, nok: State): State {
		return effects.check(opening(pattern), construct.tokenize.call(this, effects, ok, nok), nok);
	}
	return { ...construct, name: `monti-${construct.name}`, tokenize };
}

function componentBalance(line: string): number {
	let balance = 0;
	for (const [, closing, selfClosing] of line.matchAll(COMPONENT_TAG)) {
		if (closing) balance -= 1;
		else if (!selfClosing) balance += 1;
	}
	return balance;
}

const isUnbalanced = (_line: string, balance: number): boolean => balance < 0;

/** HTML 블록은 빈 줄이나, 그 블록을 감싼 컴포넌트의 닫는 태그 앞에서 끝난다. */
const htmlContinues = (next: string, balance: number): boolean =>
	next.trim() !== "" && !(balance === 0 && COMPONENT_CLOSING.test(next));

const HTML_LINES: LineBlock = {
	block: "htmlFlow",
	line: "htmlFlowData",
	balanceOf: componentBalance,
	refuses: isUnbalanced,
	continues: htmlContinues,
};

function tokenizeHtmlBlock(this: TokenizeContext, effects: Effects, ok: State, nok: State): State {
	// 문단에 끼어들 수 있는지는 `this`에 있어, 미리 볼 때도 같은 `this`로 부른다.
	const tokenize = (inner: Effects, innerOk: State, innerNok: State): State =>
		htmlFlow.tokenize.call(this, inner, innerOk, innerNok);
	const asHtml: Construct = { tokenize, partial: true };
	const whole = htmlFlow.tokenize.call(this, effects, ok, nok);
	const untilBlank = effects.check(asHtml, lineBlock(HTML_LINES, effects, ok, nok), nok);
	return effects.check(opening(RAW_HTML), whole, effects.check(opening(HTML), untilBlank, nok));
}

const htmlBlock: Construct = {
	name: "montiHtmlFlow",
	concrete: true,
	resolveTo: htmlFlow.resolveTo,
	tokenize: tokenizeHtmlBlock,
};

function bracketBalance(line: string): number {
	return (line.match(/[([{]/g)?.length ?? 0) - (line.match(/[)\]}]/g)?.length ?? 0);
}

const isNotEsm = (line: string, _balance: number, isFirst: boolean): boolean => isFirst && !ESM.test(line);

/** ESM 문은 열린 괄호가 없는 빈 줄에서 끝난다. */
const esmContinues = (next: string, balance: number): boolean => balance > 0 || next.trim() !== "";

const ESM_LINES: LineBlock = {
	block: "mdxjsEsm",
	line: "mdxjsEsmData",
	balanceOf: bracketBalance,
	refuses: isNotEsm,
	continues: esmContinues,
};

function tokenizeEsm(this: TokenizeContext, effects: Effects, ok: State, nok: State): State {
	const statement = lineBlock(ESM_LINES, effects, ok, nok);
	return (code) => (this.now().column > 1 || this.interrupt ? nok(code) : statement(code));
}

const esm: Construct = { name: "montiEsm", concrete: true, tokenize: tokenizeEsm };

function constructsAt(extension: Extension, content: "flow" | "text", code: number): Construct[] {
	return [extension[content]?.[code] ?? []].flat();
}

/** MDX 문법: JSX 태그, 표현식, ESM, 그리고 소문자 HTML. 들여 쓴 코드는 MDX처럼 읽지 않는다. */
export function mdxSyntax(): Extension {
	const jsx = mdxJsx();
	const jsxAt = (content: "flow" | "text") =>
		constructsAt(jsx, content, LESS_THAN).map((construct) => guarded(construct, JSX));
	const expression = mdxExpression();
	return {
		flow: {
			[LESS_THAN]: [htmlBlock, ...jsxAt("flow")],
			[LEFT_BRACE]: constructsAt(expression, "flow", LEFT_BRACE),
			[LETTER_E]: esm,
			[LETTER_I]: esm,
		},
		text: {
			[LESS_THAN]: [guarded(autolink, /^</), guarded(htmlText, HTML), ...jsxAt("text")],
			[LEFT_BRACE]: constructsAt(expression, "text", LEFT_BRACE),
		},
		disable: { null: ["autolink", "codeIndented", "htmlFlow", "htmlText"] },
	};
}
