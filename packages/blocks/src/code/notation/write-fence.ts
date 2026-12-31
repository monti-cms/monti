import type { Block } from "@monti-cms/core";
import { type CodeBlockAttrs, codeOf } from "../shape";
import type { CodeRule, CommentSyntax, LineEffect, TextEffectRange } from "../types";
import { writeAttrs } from "./attrs";
import { commentSyntax } from "./comment-syntax";
import { lineRanges } from "./line-ranges";
import { writeMeta } from "./meta";
import { wordOfEffect } from "./names";

const comment = ({ prefix, postfix }: CommentSyntax, ...parts: string[]) =>
	[prefix, ...parts, postfix].filter(Boolean).join(" ");

/** `/`와 줄바꿈을 이스케이프한 정규식. 이미 이스케이프한 것은 그대로 둔다. */
const writePattern = (pattern: string) =>
	pattern.replace(/\\[\s\S]|[/\n]/g, (token) => {
		if (token === "/") return "\\/";
		return token.endsWith("\n") ? "\\n" : token;
	});

const writeRule = (syntax: CommentSyntax, { scope, name, pattern, flags, attrs }: CodeRule) =>
	comment(
		syntax,
		`@${scope === "document" ? "document" : "char"} ${name} {re:/${writePattern(pattern)}/${flags}}`,
		...writeAttrs(attrs),
	);

const writeRange = (syntax: CommentSyntax, { name, from, to, attrs }: TextEffectRange) =>
	comment(syntax, `@char ${name} {${from}-${to}}`, ...writeAttrs(attrs));

const writeEffect = (syntax: CommentSyntax, { name, start, end, attrs }: LineEffect) =>
	comment(syntax, `@line ${name} {0-${end - start - 1}}`, ...writeAttrs(attrs));

/** Shiki 표기로 적을 수 있는 효과인지. */
const isShiki = ({ name, attrs }: LineEffect) => wordOfEffect(name) !== undefined && writeAttrs(attrs).length === 0;

function writeShiki({ name, start, end }: LineEffect): string {
	const count = end - start;
	return `[!code ${wordOfEffect(name)}${count > 1 ? `:${count}` : ""}]`;
}

/**
 * 한 줄에서 시작하는 효과를 주석으로 적을 것과 줄 끝에 Shiki 표기로 적을 것으로 나눈다. 다시 읽어도 차례가 같도록 뒤쪽에 이어진 것만 줄 끝에
 * 적는다. 비었거나 빈칸으로 끝나는 줄은 표기를 붙이면 달라져서 모두 주석으로 적는다.
 */
function splitEffects(text: string, effects: readonly LineEffect[]): [comments: LineEffect[], marks: LineEffect[]] {
	const isPlain = text !== "" && text === text.trimEnd();
	const at = isPlain ? effects.findLastIndex((effect) => !isShiki(effect)) + 1 : effects.length;
	return [effects.slice(0, at), effects.slice(at)];
}

/** 줄마다 그 위에 적을 규칙. 문서 전체 규칙은 앞선 한 줄 규칙 곁에 적어, 다시 읽어도 규칙의 차례가 같다. */
function rulesByLine(rules: readonly CodeRule[], count: number): CodeRule[][] {
	const byLine: CodeRule[][] = Array.from({ length: count }, () => []);
	let at = 0;
	for (const rule of rules) {
		const line = rule.scope === "line" ? (rule.line ?? -1) : at;
		if (!byLine[line]) continue;
		byLine[line].push(rule);
		at = line;
	}
	return byLine;
}

/** 코드 블록을 펜스로 적는다. `readFence`로 읽으면 같은 블록이 된다. */
export function writeFence(block: Pick<Block, "attrs" | "content">): { lang: string; meta: string; value: string } {
	const attrs = (block.attrs ?? {}) as CodeBlockAttrs;
	const { language = "", lines = [], rules = [] } = attrs;
	const syntax = commentSyntax(language);
	const ranges = lineRanges(block.content ?? []);
	const code = codeOf(block.content).split("\n");
	const ruled = rulesByLine(rules, code.length);
	const written = code.flatMap((text, line) => {
		const indent = text.slice(0, text.length - text.trimStart().length);
		const [comments, marks] = splitEffects(
			text,
			lines.filter(({ start }) => start === line),
		);
		const above = [
			...ruled[line].map((rule) => writeRule(syntax, rule)),
			...comments.map((effect) => writeEffect(syntax, effect)),
			...ranges[line].map((range) => writeRange(syntax, range)),
		].map((each) => indent + each);
		return [...above, marks.length > 0 ? `${text} ${comment(syntax, ...marks.map(writeShiki))}` : text];
	});
	return { lang: language, meta: writeMeta(attrs), value: written.join("\n") };
}
