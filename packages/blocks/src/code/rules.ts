import { isRiskyPattern } from "./pattern";
import { lineStarts } from "./shape";
import type { CodeRange, CodeRule } from "./types";
import { MAX_RULE_CODE_CHARS, MAX_RULE_MATCHES, MAX_RULE_PATTERN_CHARS } from "./values";

const FLAGS = /^[dgimsuy]*$/;

/** 규칙이 쓰는 정규식. 늘 전체에서 찾는다(`g`). 읽을 수 없거나 쓰기에 위험하면 `null`이다. */
export function ruleRegex({ pattern, flags }: Pick<CodeRule, "pattern" | "flags">): RegExp | null {
	if (pattern.length > MAX_RULE_PATTERN_CHARS || !FLAGS.test(flags)) return null;
	try {
		const regex = new RegExp(pattern, flags.includes("g") ? flags : `${flags}g`);
		return isRiskyPattern(pattern, flags) || regex.test("") ? null : regex;
	} catch {
		return null;
	}
}

/** `at`에 있는 글자 하나의 길이. 서로게이트 쌍은 둘이다. */
const charLength = (text: string, at: number) => ((text.codePointAt(at) ?? 0) > 0xffff ? 2 : 1);

/** `text`에서 `regex`가 맞는 곳들. 길이가 없는 곳은 넣지 않는다. */
function matchesIn(regex: RegExp, text: string): CodeRange[] {
	const found: CodeRange[] = [];
	for (let match = regex.exec(text); match && found.length < MAX_RULE_MATCHES; match = regex.exec(text)) {
		const { index } = match;
		if (match[0] === "") regex.lastIndex = index + charLength(text, index);
		else found.push({ from: index, to: index + match[0].length });
	}
	return found;
}

/** 규칙이 찾는 곳들. 자리는 코드 전체에서 센다. */
export function ruleRanges(rule: CodeRule, code: string): CodeRange[] {
	const regex = code.length > MAX_RULE_CODE_CHARS ? null : ruleRegex(rule);
	if (!regex) return [];
	if (rule.scope === "document") return matchesIn(regex, code);
	const { line = -1 } = rule;
	const base = lineStarts(code)[line];
	if (base === undefined) return [];
	return matchesIn(regex, code.split("\n")[line]).map(({ from, to }) => ({ from: base + from, to: base + to }));
}
