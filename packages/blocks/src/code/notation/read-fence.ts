import { type CodeBlockAttrs, lineStarts } from "../shape";
import type { CodeFence, CodeRule, CommentSyntax, Inline, LineEffect, TextEffectRange } from "../types";
import { COLLAPSE } from "../values";
import { readableSyntaxes } from "./comment-syntax";
import { contentOf } from "./content";
import { type Directive, readDirective } from "./directive";
import { readMeta } from "./meta";
import { readShikiNotation, type ShikiNotation } from "./shiki-notation";

/** 펜스를 한 줄씩 읽어 모은 것. */
interface Draft {
	/** 지시자를 뺀 코드 줄. */
	code: string[];
	lines: LineEffect[];
	rules: CodeRule[];
	chars: (TextEffectRange & { line: number })[];
	/** 다음 코드 줄에 붙을 지시자. */
	pending: Directive[];
	/** 아직 닫지 않은 접기. */
	opened: Omit<LineEffect, "end">[];
}

/** 지시자를 `line`번째 코드 줄에 붙인다. */
function attach({ lines, rules, chars }: Draft, directive: Directive, line: number): void {
	if (directive.kind === "line") {
		const { effect } = directive;
		lines.push({ ...effect, start: line + effect.start, end: line + effect.end });
	} else if (directive.kind === "char") chars.push({ ...directive.effect, line });
	else if (directive.kind === "rule")
		rules.push(directive.rule.scope === "document" ? directive.rule : { ...directive.rule, line });
}

function keep(draft: Draft, text: string): void {
	const line = draft.code.push(text) - 1;
	for (const directive of draft.pending) attach(draft, directive, line);
	draft.pending = [];
}

function closeFold({ code, lines, opened }: Draft): void {
	const fold = opened.pop();
	if (fold) lines.push({ ...fold, end: code.length });
}

function takeDirective(draft: Draft, directive: Directive): void {
	if (directive.kind === "close") closeFold(draft);
	else if (directive.kind === "open") {
		const { attrs } = directive;
		draft.opened.push({ name: COLLAPSE, start: draft.code.length, ...(attrs ? { attrs } : {}) });
	} else draft.pending.push(directive);
}

/** 코드 줄의 표기는 그 줄부터, 표기만 있는 줄은 다음 코드 줄부터 걸린다. */
function takeNotation(draft: Draft, { text, effects, rules }: ShikiNotation): void {
	const directives: Directive[] = [
		...rules.map((rule) => ({ kind: "rule" as const, rule })),
		...effects.map(({ name, count }) => ({ kind: "line" as const, effect: { name, start: 0, end: count } })),
	];
	if (text === "") {
		draft.pending.push(...directives);
		return;
	}
	keep(draft, text);
	for (const directive of directives) attach(draft, directive, draft.code.length - 1);
}

function readLine(draft: Draft, line: string, syntaxes: readonly CommentSyntax[]): void {
	const directive = readDirective(line, syntaxes);
	const notation = directive ? undefined : readShikiNotation(line, syntaxes);
	if (directive) takeDirective(draft, directive);
	else if (notation) takeNotation(draft, notation);
	else keep(draft, line);
}

/** 코드 안에 남는 줄 효과를 시작 줄 차례로. */
const fittedLines = ({ code, lines }: Draft): LineEffect[] =>
	lines
		.map((effect) => ({ ...effect, end: Math.min(effect.end, code.length) }))
		.filter(({ start, end }) => start < end)
		.sort((a, b) => a.start - b.start);

/** 줄 안의 글자 효과를 코드 전체의 자리로 옮긴다. 줄 끝의 줄바꿈까지 걸 수 있다. */
function charRanges({ chars, code }: Draft): TextEffectRange[] {
	const starts = lineStarts(code.join("\n"));
	return chars.map(({ line, from, to, ...effect }) => {
		const [base, end] = [starts[line], code[line].length + 1];
		return { ...effect, from: base + from, to: base + Math.min(to, end) };
	});
}

/** 언어 없이 메타부터 적은 펜스는 첫 낱말이 언어 자리에 들어온다. 그 낱말을 메타로 되돌린다. */
export function splitLanguage({ lang, meta }: Pick<CodeFence, "lang" | "meta">): { language?: string; meta: string } {
	const word = lang ?? "";
	if (/[={]|^(?:showLineNumbers|lnum)$/.test(word)) return { meta: [word, meta].join(" ") };
	return { language: word, meta: meta ?? "" };
}

/** 코드 펜스를 코드 블록으로 읽는다. Shiki 표기와 Monti 주석은 코드에서 빼내 줄 효과와 규칙, 마크로 옮긴다. */
export function readFence(fence: CodeFence): { attrs: CodeBlockAttrs; content: Inline[] } {
	const { language, meta } = splitLanguage(fence);
	const draft: Draft = { code: [], lines: [], rules: [], chars: [], pending: [], opened: [] };
	const syntaxes = readableSyntaxes(language);
	for (const line of fence.value.split("\n")) readLine(draft, line, syntaxes);
	const lines = fittedLines(draft);
	// 문서 전체 규칙은 뒤에 코드 줄이 없어도 규칙이다.
	const last = draft.pending.flatMap((each) =>
		each.kind === "rule" && each.rule.scope === "document" ? each.rule : [],
	);
	const rules = [...draft.rules, ...last];
	const attrs: CodeBlockAttrs = {
		...(language ? { language } : {}),
		...readMeta(meta),
		...(lines.length > 0 ? { lines } : {}),
		...(rules.length > 0 ? { rules } : {}),
	};
	return { attrs, content: contentOf(draft.code.join("\n"), charRanges(draft)) };
}
