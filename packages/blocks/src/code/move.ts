import { withoutClashes } from "./folds";
import { lineStarts } from "./shape";
import type { CodeRule, LineEffect } from "./types";

/** 옛 줄이 고친 코드에서 몇 번째 줄인지. 지워진 줄은 `null`이다. */
type LineMover = (line: number) => number | null;

/** 코드의 `from`부터 `to` 앞까지를 `inserted`로 바꾼 편집을 따라 줄을 옮기는 함수. */
function lineMover(before: string, from: number, to: number, inserted: string): LineMover {
	const starts = lineStarts(before);
	const first = starts.findLastIndex((start) => start <= from);
	const last = starts.findLastIndex((start) => start <= to);
	const added = lineStarts(inserted).length - 1;
	const isFromStart = starts[first] === from;
	const lastEnd = (starts[last + 1] ?? before.length + 1) - 1;
	/** 앞줄에 붙은 마지막 줄에 남은 글이 없는지. */
	const isLastGone = !isFromStart && to === lastEnd && inserted === "";
	return (line) => {
		if (line < first) return line;
		if (line > last) return line + added - (last - first);
		if (first === last) return isFromStart ? first + added : first;
		if (line === first) return isFromStart ? null : first;
		return line === last && !isLastGone ? first + added : null;
	};
}

function moveEffect(effect: LineEffect, move: LineMover, lineCount: number): LineEffect[] {
	const moved: number[] = [];
	for (let line = effect.start; line < Math.min(effect.end, lineCount); line += 1) {
		const now = move(line);
		if (now !== null) moved.push(now);
	}
	const [start] = moved;
	return start === undefined ? [] : [{ ...effect, start, end: (moved.at(-1) ?? start) + 1 }];
}

/** 코드 `before`의 `from`부터 `to` 앞까지를 `inserted`로 바꾼 뒤의 줄 효과. 줄이 모두 지워진 효과는 빠진다. */
export function moveLineEffects(
	effects: readonly LineEffect[],
	before: string,
	from: number,
	to: number,
	inserted: string,
): LineEffect[] {
	const move = lineMover(before, from, to, inserted);
	const lineCount = before.split("\n").length;
	return withoutClashes(effects.flatMap((effect) => moveEffect(effect, move, lineCount)));
}

/** 같은 편집 뒤의 규칙. 한 줄 규칙은 그 줄을 따라가고, 줄이 지워지면 빠진다. */
export function moveLineRules(
	rules: readonly CodeRule[],
	before: string,
	from: number,
	to: number,
	inserted: string,
): CodeRule[] {
	const move = lineMover(before, from, to, inserted);
	return rules.flatMap((rule) => {
		if (rule.scope !== "line" || rule.line === undefined) return [rule];
		const line = move(rule.line);
		return line === null ? [] : [{ ...rule, line }];
	});
}
