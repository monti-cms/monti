import { ruleRegex } from "../rules";
import type { CodeRule, CommentSyntax } from "../types";
import { effectOfWord } from "./names";

/** 줄 끝의 Shiki 표기를 읽은 것. */
export interface ShikiNotation {
	/** 표기를 뺀 줄. */
	text: string;
	effects: { name: string; count: number }[];
	rules: CodeRule[];
}

const WORD = "word:";

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const notationRegex = ({ prefix, postfix }: CommentSyntax) =>
	new RegExp(`${escaped(prefix)}\\s*((?:\\[!code [^\\]]+\\]\\s*)+)${escaped(postfix)}$`);

/** 표기 하나를 읽어 넣는다. 모르는 표기면 `false`다. */
function readMark(mark: string, into: ShikiNotation): boolean {
	if (mark.startsWith(WORD)) {
		const pattern = escaped(mark.slice(WORD.length));
		const rule: CodeRule = { scope: "document", name: "bold", pattern, flags: "g" };
		into.rules.push(rule);
		return ruleRegex(rule) !== null;
	}
	const [, word = "", count = "1"] = /^([^:]+)(?::([1-9]\d*))?$/.exec(mark) ?? [];
	const name = effectOfWord(word);
	if (name) into.effects.push({ name, count: Number(count) });
	return name !== undefined;
}

/** 줄 끝에 주석으로 적은 Shiki 표기. 없거나 모르는 표기가 섞여 있으면 `undefined`고, 그 줄은 코드다. */
export function readShikiNotation(line: string, syntaxes: readonly CommentSyntax[]): ShikiNotation | undefined {
	if (!line.includes("[!code ")) return undefined;
	const source = line.trimEnd();
	for (const syntax of syntaxes) {
		const match = notationRegex(syntax).exec(source);
		if (!match) continue;
		const read: ShikiNotation = { text: source.slice(0, match.index).trimEnd(), effects: [], rules: [] };
		const marks = [...match[1].matchAll(/\[!code ([^\]]+)\]/g)];
		return marks.every(([, mark]) => readMark(mark, read)) ? read : undefined;
	}
}
