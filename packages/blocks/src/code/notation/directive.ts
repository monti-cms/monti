import { ruleRegex } from "../rules";
import type { CodeRule, CommentSyntax, LineEffect, TextEffectRange } from "../types";
import { ANCHOR, COLLAPSE, EFFECT_NAME } from "../values";
import { readAttrs } from "./attrs";
import { textEffectOf } from "./names";

/** 주석 한 줄에 적은 Monti 지시자. 줄 번호는 다음 코드 줄에서 센다. */
export type Directive =
	| { kind: "line"; effect: LineEffect }
	| { kind: "open"; attrs: LineEffect["attrs"] }
	| { kind: "close" }
	| { kind: "char"; effect: TextEffectRange }
	| { kind: "rule"; rule: CodeRule };

const BODY = /^@(line|char|document)\s+(\S+)\s*(.*)$/s;
const RANGE = /^\{(\d+)-(\d+)\}\s*(.*)$/s;
const PATTERN = /^\{re:\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\[])+)\/([a-z]*)\}\s*(.*)$/s;

/** 주석 한 줄의 글. 그 언어의 주석이 아니면 `undefined`다. */
function commentBody(line: string, { prefix, postfix }: CommentSyntax): string | undefined {
	const source = line.trim();
	if (!source.startsWith(prefix) || !source.endsWith(postfix)) return undefined;
	return source.slice(prefix.length, source.length - postfix.length).trim();
}

/** 줄 효과의 속성. 줄 효과에 없는 속성은 버린다. */
function lineAttrs(attrs: ReadonlyMap<string, string | true>): LineEffect["attrs"] {
	const id = attrs.get("id");
	const read = {
		...(attrs.get("open") === true ? { open: true as const } : {}),
		...(typeof id === "string" ? { id } : {}),
	};
	return Object.keys(read).length > 0 ? read : undefined;
}

/** 글자 효과의 속성. `content`는 `text`의 다른 이름이다. */
function textAttrs(source: string): { attrs?: NonNullable<CodeRule["attrs"]> } | undefined {
	const attrs = readAttrs(source);
	if (!attrs) return undefined;
	const text = attrs.get("text") ?? attrs.get("content");
	const read = {
		...(attrs.get("open") === true ? { open: true as const } : {}),
		...(typeof text === "string" ? { text } : {}),
	};
	return Object.keys(read).length > 0 ? { attrs: read } : {};
}

/** `@line`. 범위를 적지 않으면 다음 한 줄이고, 접기는 `collapse end`까지다. */
function lineDirective(name: string, rest: string): Directive | undefined {
	if (name === COLLAPSE && rest === "end") return { kind: "close" };
	const [, from, to, tail] = RANGE.exec(rest) ?? [];
	const read = readAttrs(tail ?? rest);
	if (!read || !EFFECT_NAME.test(name)) return undefined;
	const attrs = lineAttrs(read);
	if (name === ANCHOR && !attrs?.id) return undefined;
	const extra = attrs ? { attrs } : {};
	if (from !== undefined) return { kind: "line", effect: { name, start: Number(from), end: Number(to) + 1, ...extra } };
	// 글로 적은 주석(`// @line numbers are off`)을 지시자로 읽지 않는다.
	if (read.size !== Object.keys(attrs ?? {}).length) return undefined;
	return name === COLLAPSE ? { kind: "open", attrs } : { kind: "line", effect: { name, start: 0, end: 1, ...extra } };
}

/** 적을 때 이스케이프한 `/`를 되돌린다. 다른 이스케이프(`\\`)는 그대로 둔다. */
const readPattern = (source: string) => source.replace(/\\[\s\S]/g, (token) => (token === "\\/" ? "/" : token));

/** `{re:/…/}`를 적은 `@char`와 `@document`. */
function ruleDirective(scope: CodeRule["scope"], alias: string, rest: string): Directive | undefined {
	const name = textEffectOf(alias);
	const [, pattern, flags, tail] = PATTERN.exec(rest) ?? [];
	const extra = tail === undefined ? undefined : textAttrs(tail);
	if (!name || !extra) return undefined;
	const rule: CodeRule = { scope, name, pattern: readPattern(pattern), flags, ...extra };
	return ruleRegex(rule) ? { kind: "rule", rule } : undefined;
}

/** 글자 범위를 적은 `@char`. */
function charDirective(alias: string, rest: string): Directive | undefined {
	const name = textEffectOf(alias);
	const [, from, to, tail] = RANGE.exec(rest) ?? [];
	const extra = tail === undefined ? undefined : textAttrs(tail);
	if (!name || !extra) return undefined;
	return { kind: "char", effect: { name, from: Number(from), to: Number(to), ...extra } };
}

/** 줄에 적은 지시자. 지시자가 아니거나 읽을 수 없으면 `undefined`고, 그 줄은 코드다. */
export function readDirective(line: string, syntaxes: readonly CommentSyntax[]): Directive | undefined {
	for (const syntax of syntaxes) {
		const [, scope, name, rest] = BODY.exec(commentBody(line, syntax) ?? "") ?? [];
		if (scope === "line") return lineDirective(name, rest);
		if (scope === "char") return charDirective(name, rest) ?? ruleDirective("line", name, rest);
		if (scope === "document") return ruleDirective("document", name, rest);
	}
}
