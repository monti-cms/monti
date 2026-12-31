import { ruleRegex } from "../../code/rules";
import type { CodeRule } from "../../code/types";
import { type CodeTextEffect, MAX_RULE_PATTERN_CHARS } from "../../code/values";

export const EFFECT_LABELS: Readonly<Record<CodeTextEffect, string>> = {
	bold: "굵게",
	italic: "기울임",
	strike: "취소선",
	underline: "밑줄",
	codeFold: "글자 접기",
	codeTip: "툴팁",
};

/** 글자 그대로를 찾는 정규식. */
export const literalPattern = (text: string): string =>
	text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&").replaceAll("\n", "\\n");

function patternProblem({ pattern, flags }: CodeRule): string | null {
	if (pattern === "") return "찾을 글자를 적어 주세요";
	if (pattern.length > MAX_RULE_PATTERN_CHARS) return `${MAX_RULE_PATTERN_CHARS}자까지 적을 수 있어요`;
	try {
		if (new RegExp(pattern, flags).test("")) return "빈 글자까지 찾는 정규식이에요";
	} catch {
		return "정규식 문법이 맞지 않아요";
	}
	return ruleRegex({ pattern, flags }) ? null : "코드가 멈출 수 있는 정규식이에요";
}

export interface RuleProblem {
	/** 고칠 칸. */
	field: "pattern" | "text" | "line";
	message: string;
}

/** 저장할 수 없는 규칙이면 그 까닭. */
export function ruleProblem(rule: CodeRule, lineCount: number): RuleProblem | null {
	const message = patternProblem(rule);
	if (message) return { field: "pattern", message };
	if (rule.name === "codeTip" && !rule.attrs?.text?.trim()) return { field: "text", message: "툴팁 글을 적어 주세요" };
	const { line = -1 } = rule;
	const isOutside = rule.scope === "line" && !(Number.isInteger(line) && 0 <= line && line < lineCount);
	return isOutside ? { field: "line", message: "코드에 없는 줄이에요" } : null;
}

/** 효과를 바꾼 규칙. 앞 효과에만 쓰던 속성은 남기지 않는다. */
export function withEffect({ attrs: _attrs, ...rule }: CodeRule, name: CodeTextEffect): CodeRule {
	return { ...rule, name };
}
