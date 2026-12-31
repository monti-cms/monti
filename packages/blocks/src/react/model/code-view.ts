import { lineRanges } from "../../code/notation/line-ranges";
import { ruleRanges } from "../../code/rules";
import { lineStarts } from "../../code/shape";
import type {
	CodeRange,
	CodeRule,
	CodeToken,
	LineEffect,
	Mark,
	ResolvedCodeBlock,
	TextEffectRange,
} from "../../code/types";
import { ANCHOR, COLLAPSE, type CodeTextEffect, isTextEffect } from "../../code/values";

/** 줄 안의 색 조각, 또는 글자 효과나 사이트의 마크가 걸린 조각들. */
export type CodePiece = CodeToken | CodeMarkPiece | CodeSitePiece;

/** 사이트가 더한 마크가 걸린 조각들. 관리자 화면의 발행본에만 있다. */
interface CodeSitePiece {
	site: Mark;
	pieces: CodePiece[];
}

interface CodeMarkPiece {
	mark: CodeTextEffect;
	/** 처음부터 펼친 `codeFold`인지. */
	open: boolean;
	/** `codeTip`의 설명과 주석 목록의 번호. 다른 효과에서는 비어 있다. */
	note: string;
	number: number;
	pieces: CodePiece[];
}

/** 그릴 줄 하나. */
export interface CodeLineView {
	/** 1부터 세는 줄 번호. */
	number: number;
	effects: string[];
	anchors: string[];
	/** 이 줄에서 시작하는 첫 앵커. 없으면 비어 있다. */
	opens: string;
	pieces: CodePiece[];
}

/** 첫 줄만 남기고 접는 줄들. */
interface CodeFoldView {
	open: boolean;
	head: CodeLineView;
	rest: CodePart[];
}

export type CodePart = CodeLineView | CodeFoldView;

export interface CodeView {
	parts: CodePart[];
	lineCount: number;
	/** `codeTip`의 설명을 번호 차례로. */
	notes: string[];
}

/** 넓게 걸린 효과가 좁은 효과를 품도록 그리는 차례. 여닫는 것이 가장 바깥이다. */
const DEPTH: Partial<Record<string, number>> = { codeFold: 0, codeTip: 1 };
const depthOf = ({ name }: TextEffectRange) => DEPTH[name] ?? 2;

const noteOf = ({ attrs }: TextEffectRange) => (typeof attrs?.text === "string" ? attrs.text : "");
const isDrawable = (range: TextEffectRange) =>
	isTextEffect(range.name) && (range.name !== "codeTip" || noteOf(range) !== "");

/** 줄마다의 글자 효과에 규칙이 찾은 곳을 더한다. 여러 줄에 걸친 곳은 줄마다 나눈다. */
function addRule(byLine: TextEffectRange[][], rule: CodeRule, code: string, starts: readonly number[]): void {
	const { name, attrs } = rule;
	for (const { from, to } of ruleRanges(rule, code)) {
		let line = starts.findLastIndex((start) => start <= from);
		for (; starts[line] < to; line += 1)
			byLine[line].push({ name, attrs, from: Math.max(0, from - starts[line]), to: to - starts[line] });
	}
}

function textEffects({ code, content, rules }: ResolvedCodeBlock): TextEffectRange[][] {
	const byLine = lineRanges(content);
	const starts = lineStarts(code);
	for (const rule of rules) addRule(byLine, rule, code, starts);
	return byLine.map((ranges) => ranges.filter(isDrawable).sort((a, b) => depthOf(a) - depthOf(b)));
}

/** 색 조각들에서 `from`부터 `to` 앞까지. */
function cutTokens(tokens: readonly CodeToken[], from: number, to: number): CodeToken[] {
	let at = 0;
	return tokens.flatMap((token) => {
		const start = at;
		at += token.text.length;
		const text = token.text.slice(Math.max(0, from - start), Math.max(0, to - start));
		return text === "" ? [] : [{ ...token, text }];
	});
}

/** 주석 목록에서 설명의 번호. 같은 설명은 번호를 함께 쓴다. */
function numberOf(notes: string[], note: string): number {
	const found = notes.indexOf(note);
	return found === -1 ? notes.push(note) : found + 1;
}

const overlaps = (range: CodeRange, from: number, to: number) => Math.max(range.from, from) < Math.min(range.to, to);

function markOf({ name, attrs }: TextEffectRange, note: string, notes: string[]): Omit<CodeMarkPiece, "pieces"> {
	const number = note === "" ? 0 : numberOf(notes, note);
	return { mark: name as CodeTextEffect, open: attrs?.open === true, note, number };
}

/** 한 줄의 색 조각을 글자 효과로 감싼다. 겹치면 앞의 효과가 뒤의 효과를 품는다. */
function piecesIn(
	tokens: readonly CodeToken[],
	ranges: readonly TextEffectRange[],
	{ from, to }: CodeRange,
	notes: string[],
): CodePiece[] {
	const pieces: CodePiece[] = [];
	let at = from;
	let left = ranges.filter((range) => overlaps(range, from, to));
	while (left.length > 0) {
		const [range, ...others] = left;
		const inside = { from: Math.max(at, range.from), to: Math.min(to, range.to) };
		pieces.push(...piecesIn(tokens, others, { from: at, to: inside.from }, notes));
		const mark = markOf(range, range.name === "codeTip" ? noteOf(range) : "", notes);
		pieces.push({ ...mark, pieces: piecesIn(tokens, others, inside, notes) });
		at = inside.to;
		left = others.filter((other) => overlaps(other, inside.to, to));
	}
	return [...pieces, ...cutTokens(tokens, at, to)];
}

/** 줄마다 걸린 효과와 앵커의 이름. 이름이 같은 앵커는 처음 것만 센다. */
function namesByLine(lines: readonly LineEffect[], lineCount: number) {
	const byLine = Array.from({ length: lineCount }, () => ({
		effects: new Set<string>(),
		anchors: new Set<string>(),
		opens: "",
	}));
	const seen = new Set<string>();
	for (const { name, start, end, attrs } of lines) {
		const id = attrs?.id ?? "";
		if (name === COLLAPSE || (name === ANCHOR && (id === "" || seen.has(id)))) continue;
		if (name === ANCHOR) {
			seen.add(id);
			byLine[start].opens ||= id;
		}
		for (const line of byLine.slice(start, end)) {
			if (name === ANCHOR) line.anchors.add(id);
			else line.effects.add(name);
		}
	}
	return byLine;
}

/** 접기를 따라 줄들을 묶는다. 한 줄짜리 접기는 접을 것이 없어 그냥 줄로 둔다. */
function partsOf(lines: readonly CodeLineView[], folds: ReadonlyMap<number, LineEffect>, from: number, to: number) {
	const parts: CodePart[] = [];
	let at = from;
	while (at < to) {
		const fold = folds.get(at);
		const end = fold ? Math.min(fold.end, to) : at + 1;
		if (end - at > 1)
			parts.push({ open: fold?.attrs?.open === true, head: lines[at], rest: partsOf(lines, folds, at + 1, end) });
		else parts.push(lines[at]);
		at = end;
	}
	return parts;
}

/** 색 조각이 코드와 어긋나면 그 줄은 색 없이 그린다. */
function tokensOf(text: string, tokens: readonly CodeToken[] = []): readonly CodeToken[] {
	return tokens.map((token) => token.text).join("") === text ? tokens : [{ text }];
}

/** 코드 블록을 그릴 모양으로 바꾼다. 함수가 없는 JSON 값이라 서버에서 만들어 브라우저로 넘길 수 있다. */
export function codeViewOf(source: ResolvedCodeBlock, painted: readonly CodeToken[][] = []): CodeView {
	const texts = source.code.split("\n");
	const ranges = textEffects(source);
	const names = namesByLine(source.lines, texts.length);
	const notes: string[] = [];
	const lines = texts.map((text, index) => ({
		number: index + 1,
		effects: [...names[index].effects],
		anchors: [...names[index].anchors],
		opens: names[index].opens,
		pieces: piecesIn(tokensOf(text, painted[index]), ranges[index], { from: 0, to: text.length }, notes),
	}));
	const folds = source.lines.filter(({ name }) => name === COLLAPSE).map((fold) => [fold.start, fold] as const);
	return { parts: partsOf(lines, new Map(folds), 0, lines.length), lineCount: lines.length, notes };
}
