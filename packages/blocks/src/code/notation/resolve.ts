import type { Block } from "@monti-cms/core";
import { withoutClashes } from "../folds";
import { ruleRegex } from "../rules";
import { CodeRuleShape, codeOf, LineEffectShape, ownValue } from "../shape";
import type { CodeRule, Inline, LineEffect, ResolvedCodeBlock } from "../types";
import { isTextEffect } from "../values";
import { readMeta } from "./meta";
import { readFence, splitLanguage } from "./read-fence";

type CodeSource = Pick<Block, "attrs" | "content">;

const hasTextEffect = (part: Inline) =>
	part.type === "text" && (part.marks ?? []).some(({ type }) => isTextEffect(type));

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** 그릴 수 있는 줄 효과만 남기고, 코드 밖으로 나간 끝은 자른다. */
const usableLines = (value: unknown, lineCount: number): LineEffect[] =>
	listOf(value)
		.flatMap((each) => LineEffectShape.safeParse(each).data ?? [])
		.map((effect) => ({ ...effect, end: Math.min(effect.end, lineCount) }))
		.filter(({ start, end }) => start < end);

const usableRules = (value: unknown): CodeRule[] =>
	listOf(value)
		.flatMap((each) => CodeRuleShape.safeParse(each).data ?? [])
		.filter((rule) => ruleRegex(rule) !== null);

const stringOf = ({ attrs }: CodeSource, key: string): string | undefined => {
	const value = ownValue(attrs, key);
	return typeof value === "string" ? value : undefined;
};

/** 줄 효과나 규칙, 글자 효과가 이미 있는 블록은 코드를 그대로 두고, 아니면 코드 안의 표기를 읽는다. */
function readBlock(block: CodeSource): ReturnType<typeof readFence> {
	const { attrs, content = [] } = block;
	const fence = { lang: stringOf(block, "language"), meta: stringOf(block, "meta"), value: codeOf(content) };
	const [lines, rules] = [ownValue(attrs, "lines"), ownValue(attrs, "rules")];
	if (lines === undefined && rules === undefined && !content.some(hasTextEffect)) return readFence(fence);
	const { language, meta } = splitLanguage(fence);
	const lineCount = fence.value.split("\n").length;
	return {
		attrs: { language, ...readMeta(meta), lines: usableLines(lines, lineCount), rules: usableRules(rules) },
		content,
	};
}

/** 블록에 직접 적은 줄 번호 설정. 적지 않았으면 `undefined`다. */
const lineNumbersOf = ({ attrs }: CodeSource): unknown =>
	["lineNumbers", "showLineNumbers", "lnum"]
		.map((key) => ownValue(attrs, key))
		.find((value) => typeof value === "boolean");

/** 코드 블록의 표기와 메타를 모두 풀어 그릴 준비를 한다. 블록에 직접 적은 파일 이름과 줄 번호가 메타보다 앞선다. */
export function resolveCodeBlock(block: CodeSource): ResolvedCodeBlock {
	const { attrs, content } = readBlock(block);
	const { language, meta, lines = [], rules = [] } = attrs;
	const title = stringOf(block, "title") ?? attrs.title;
	return {
		code: codeOf(content),
		...(language ? { language } : {}),
		...(title ? { title } : {}),
		lineNumbers: (lineNumbersOf(block) ?? attrs.lineNumbers) === true,
		...(meta ? { meta } : {}),
		lines: withoutClashes(lines),
		rules,
		content,
	};
}
