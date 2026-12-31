import { foldsClash } from "../../code/folds";
import { lineStarts } from "../../code/shape";
import type { CodeRange, LineEffect } from "../../code/types";
import { COLLAPSE } from "../../code/values";

// 줄 묶음 하나에 줄 효과와 접기를 걸고 푸는 계산. 줄은 0부터 세고 `end`는 들어가지 않는다.

export interface CodeLines {
	start: number;
	end: number;
}

/** 코드의 `offset`번째 자리가 있는 줄. */
export const lineAt = (code: string, offset: number): number =>
	lineStarts(code).findLastIndex((start) => start <= offset);

/** 고른 글자가 닿는 줄들. 줄 맨 앞에서 끝났으면 그 줄은 고르지 않은 것이다. */
export function linesOf(code: string, { from, to }: CodeRange): CodeLines {
	const start = lineAt(code, from);
	const last = to > from ? lineAt(code, to - 1) : start;
	return { start, end: last + 1 };
}

const inLines = (line: number, { start, end }: CodeLines) => start <= line && line < end;

/** `name` 효과가 걸린 줄들. */
function markedLines(effects: readonly LineEffect[], name: string): Set<number> {
	const own = effects.filter((effect) => effect.name === name);
	return new Set(own.flatMap(({ start, end }) => Array.from({ length: end - start }, (_, index) => start + index)));
}

/** `lines` 가운데 `name` 효과가 걸린 줄의 수. */
export const markedCount = (effects: readonly LineEffect[], name: string, lines: CodeLines): number =>
	[...markedLines(effects, name)].filter((line) => inLines(line, lines)).length;

const byStart = (effects: LineEffect[]) => effects.sort((a, b) => a.start - b.start);

/** 이어진 줄마다 효과 하나로 묶는다. */
function effectsOver(name: string, marked: ReadonlySet<number>): LineEffect[] {
	const effects: LineEffect[] = [];
	for (const line of [...marked].sort((a, b) => a - b)) {
		const last = effects.at(-1);
		if (last?.end === line) last.end = line + 1;
		else effects.push({ name, start: line, end: line + 1 });
	}
	return effects;
}

/** `lines`에 모두 걸려 있으면 `name` 효과를 빼고, 하나라도 비었으면 모두 건다. */
export function toggleEffect(effects: readonly LineEffect[], name: string, lines: CodeLines): LineEffect[] {
	const marked = markedLines(effects, name);
	const isFull = markedCount(effects, name, lines) === lines.end - lines.start;
	for (let line = lines.start; line < lines.end; line += 1) {
		if (isFull) marked.delete(line);
		else marked.add(line);
	}
	return byStart([...effects.filter((effect) => effect.name !== name), ...effectsOver(name, marked)]);
}

export const foldsIn = (effects: readonly LineEffect[]): LineEffect[] =>
	effects.filter(({ name }) => name === COLLAPSE);

/** 고른 줄들이 가리키는 접기: 범위가 같거나, 접기의 첫 줄 하나만 골랐을 때다. */
export const foldOver = (effects: readonly LineEffect[], { start, end }: CodeLines): LineEffect | undefined =>
	foldsIn(effects).find((fold) => fold.start === start && (fold.end === end || end - start === 1));

/** 이미 있는 접기와 함께 둘 수 없는 범위인지. */
export const clashesWithFold = (effects: readonly LineEffect[], lines: CodeLines): boolean =>
	foldsIn(effects).some((fold) => foldsClash(fold, lines));

export const addFold = (effects: readonly LineEffect[], { start, end }: CodeLines): LineEffect[] =>
	byStart([...effects, { name: COLLAPSE, start, end }]);

const isSame = (a: LineEffect, b: LineEffect) => a.name === b.name && a.start === b.start && a.end === b.end;

export const removeFold = (effects: readonly LineEffect[], fold: LineEffect): LineEffect[] =>
	effects.filter((effect) => !isSame(effect, fold));

/** 접기를 블로그에서 처음부터 펼쳐 둘지 정한다. */
export const openFold = (effects: readonly LineEffect[], fold: LineEffect, open: boolean): LineEffect[] =>
	effects.map((effect) => {
		if (!isSame(effect, fold)) return effect;
		const { attrs: _attrs, ...bare } = effect;
		return open ? { ...bare, attrs: { open: true } } : bare;
	});
