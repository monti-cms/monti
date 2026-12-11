// "파랑은 AI 전용" 검사. 토큰 층(tokens.json)과 사용 층(소스 파일) 두 겹이다.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { isBlue } from "./color.ts";
import { globMatcher } from "./glob.ts";
import { aiFlagProblems, type Problem, resolveColors, type TokenSet } from "./tokens.ts";

export interface AiUsageConfig {
	scan: string[];
	exclude: string[];
	allow: string[];
}

/** 토큰 층: AI 표시의 짝이 맞는지, AI가 아닌 색에 파랑이 없는지. */
export function checkTokenLayer(set: TokenSet, file: string, lineOf: (name: string) => number): Problem[] {
	const resolved = resolveColors(set.color);
	const blues = set.color.flatMap((token): Problem[] => {
		if (token.ai) return [];
		const values = resolved.get(token.name);
		return (["light", "dark"] as const).flatMap((mode) =>
			values && isBlue(values[mode])
				? [
						{
							file,
							line: lineOf(token.name),
							message: `${token.name}: AI 색이 아닌데 ${mode} 값 ${values[mode]}이(가) 파랑입니다`,
						},
					]
				: [],
		);
	});
	return [...aiFlagProblems(set, file, lineOf), ...blues];
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** AI 토큰을 가리키는 글자: css 변수, Tailwind 클래스, 따옴표 친 색 이름, AiColorName. */
function aiReference(aiNames: readonly string[]): RegExp {
	const names = aiNames.map(escapeRegExp).join("|");
	const parts = [
		`monti-(?:${names})(?![\\w-])`,
		"-monti-ai(?![A-Za-z0-9])",
		`["'\`](?:${names})["'\`]`,
		"\\bAiColorName\\b",
	];
	return new RegExp(parts.join("|"));
}

const COLOR_LITERAL = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?)\([^)]*\)/gi;

export function listFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true, recursive: true })
		.filter((entry) => entry.isFile() && !entry.parentPath.split(sep).includes("node_modules"))
		.map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"));
}

function fileProblems(file: string, text: string, allowed: boolean, aiRef: RegExp): Problem[] {
	return text.split("\n").flatMap((content, index): Problem[] => {
		const line = index + 1;
		const found: Problem[] = [];
		const ref = allowed ? null : aiRef.exec(content);
		if (ref) found.push({ file, line, message: `AI 전용 파일이 아닌데 AI 색(${ref[0]})을 씁니다` });
		for (const [literal] of content.matchAll(COLOR_LITERAL)) {
			if (isBlue(literal)) found.push({ file, line, message: `파랑 색 리터럴 ${literal}: 토큰을 쓰세요` });
		}
		return found;
	});
}

/** 사용 층: `root` 아래에서 `scan` 파일을 읽어, AI 전용이 아닌 파일의 AI 색 참조와 모든 파일의 파랑 리터럴을 찾는다. */
export function checkUsageLayer(root: string, config: AiUsageConfig, aiNames: readonly string[]): Problem[] {
	const scanned = globMatcher(config.scan);
	const excluded = globMatcher(config.exclude);
	const allowed = globMatcher(config.allow);
	const aiRef = aiReference(aiNames);
	return listFiles(root)
		.filter((file) => scanned(file) && !excluded(file))
		.sort()
		.flatMap((file) => fileProblems(file, readFileSync(join(root, file), "utf8"), allowed(file), aiRef));
}
