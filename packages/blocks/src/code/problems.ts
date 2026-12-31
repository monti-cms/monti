import type { Block } from "@monti-cms/core";
import { foldsClash } from "./folds";
import { ruleRegex } from "./rules";
import { CodeRuleShape, codeOf, LineEffectShape, ownValue } from "./shape";
import type { LineEffect } from "./types";
import { ANCHOR, COLLAPSE, isTextEffect } from "./values";

type Problem = string | null;

/** 처음 만난 문제. */
function firstOf<T>(items: readonly T[], problemOf: (item: T, index: number) => Problem): Problem {
	for (const [index, item] of items.entries()) {
		const problem = problemOf(item, index);
		if (problem !== null) return problem;
	}
	return null;
}

function effectProblem(effect: unknown, index: number, lineCount: number): Problem {
	const { data } = LineEffectShape.safeParse(effect);
	if (!data) return `줄 효과 ${index + 1}번의 모양이 맞지 않아요`;
	const { name, start, end, attrs } = data;
	if (end <= start || end > lineCount) return `줄 효과 ${name}(${start}–${end})이 코드에 없는 줄을 가리켜요`;
	if (name === ANCHOR && !attrs?.id?.trim()) return `줄 효과 ${ANCHOR}(${start}–${end})에 이름(id)이 없어요`;
	return null;
}

/** 앞의 것과 함께 둘 수 없는 접기나 앵커. */
function clashProblem(effect: LineEffect, index: number, effects: readonly LineEffect[]): Problem {
	const others = effects.slice(0, index).filter(({ name }) => name === effect.name);
	if (effect.name === COLLAPSE && others.some((other) => foldsClash(other, effect)))
		return `접기(${effect.start}–${effect.end})가 다른 접기와 겹쳐요`;
	if (effect.name === ANCHOR && others.some(({ attrs }) => attrs?.id === effect.attrs?.id))
		return `앵커 이름 ${effect.attrs?.id}을 두 번 썼어요`;
	return null;
}

function ruleProblem(rule: unknown, index: number, lineCount: number): Problem {
	const { data } = CodeRuleShape.safeParse(rule);
	if (!data) return `규칙 ${index + 1}번의 모양이 맞지 않아요`;
	if (!ruleRegex(data)) return `규칙의 정규식 /${data.pattern}/${data.flags}을 쓸 수 없어요`;
	const { line = lineCount } = data;
	return data.scope === "line" && line >= lineCount ? `규칙 ${index + 1}번이 코드에 없는 줄을 가리켜요` : null;
}

/** 코드 안에 쓸 수 없는 마크. */
function markProblem({ content = [] }: Block): Problem {
	const marks = content.flatMap((part) => (part.type === "text" ? (part.marks ?? []) : []));
	const wrong = marks.find(({ type }) => !isTextEffect(type));
	return wrong ? `코드 안에는 ${wrong.type} 마크를 쓸 수 없어요` : null;
}

/** 코드 블록의 줄 효과와 규칙, 글자 마크에서 처음 만난 문제. 없으면 `null`이다. */
export function codeProblems(block: Block): string | null {
	const lines = ownValue(block.attrs, "lines") ?? [];
	const rules = ownValue(block.attrs, "rules") ?? [];
	if (!Array.isArray(lines) || !Array.isArray(rules)) return "줄 효과(lines)와 규칙(rules)은 목록이어야 해요";
	const lineCount = codeOf(block.content).split("\n").length;
	return (
		firstOf(lines, (effect, index) => effectProblem(effect, index, lineCount)) ??
		firstOf<LineEffect>(lines, (effect, index) => clashProblem(effect, index, lines)) ??
		firstOf(rules, (rule, index) => ruleProblem(rule, index, lineCount)) ??
		markProblem(block)
	);
}
