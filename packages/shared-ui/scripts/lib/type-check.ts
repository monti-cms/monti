// "화면은 역할만 쓴다" 검사. 경로로 갈라, 화면은 글자 역할만, 부품은 눈금까지 쓸 수 있고 날 값은 어디서나 막는다.

import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { listFiles } from "./ai-check.ts";
import { globMatcher } from "./glob.ts";
import type { Problem } from "./tokens.ts";

export interface TypeUsageConfig {
	/** 글자 역할(과 이름 붙은 변형)만 쓸 수 있는 경로. 패키지 밖(`../admin/...`)도 된다. */
	screens: string[];
	/** 눈금을 써도 되는 부품 소스. */
	components: string[];
	exclude: string[];
}

interface Rule {
	pattern: RegExp;
	message: (match: string) => string;
	/** true면 화면 파일에만 건다. */
	screensOnly: boolean;
}

const RULES: Rule[] = [
	{
		pattern: /(?<![\w-])text-(?:monti-)?(?:prose|editor-code)(?![\w-])|--monti-text-(?:prose|editor-code)-/,
		message: (m) => `없어진 글자 역할 ${m}: body에 multiline · mono 변형을 얹어 쓰세요`,
		screensOnly: false,
	},
	{
		pattern:
			/(?<![\w-])(?:font-size|line-height|letter-spacing)\s*:\s*-?\.?\d|\b(?:fontSize|lineHeight|letterSpacing)\s*:\s*["'`]?-?\.?\d/,
		message: (m) => `날 값 글자 속성 ${m.trim()}: 글자 역할이나 눈금 토큰을 쓰세요`,
		screensOnly: false,
	},
	{
		pattern: /(?<![\w-])(?:text|leading|tracking)-\[(?:length:|percentage:)?-?\.?\d[^\]]*\]/,
		message: (m) => `날 값 Tailwind 글자 크기 ${m}: 글자 역할이나 눈금 토큰을 쓰세요`,
		screensOnly: false,
	},
	{
		pattern: /--monti-font-(?:size|line|weight|tracking)-[\w-]+/,
		message: (m) => `화면에서 글자 눈금 ${m}을(를) 씁니다: 글자 역할(--monti-text-<역할>-*)만 쓸 수 있습니다`,
		screensOnly: true,
	},
	{
		pattern: /(?<![\w-])text-(?:xs|sm|base|lg|xl|[2-9]xl)(?![\w-])/,
		message: (m) => `화면에서 Tailwind 글자 크기 ${m}을(를) 씁니다: 글자 역할을 쓰세요`,
		screensOnly: true,
	},
];

const SCANNED = /\.(?:[cm]?[jt]sx?|css|mdx?)$/;

/** 패턴의 글자 그대로인 앞머리 디렉터리(`../admin/src/screens/**` -> `../admin/src/screens`). */
function baseOf(pattern: string): string {
	const fixed: string[] = [];
	for (const segment of pattern.split("/")) {
		if (/[*?{]/.test(segment)) break;
		fixed.push(segment);
	}
	return fixed.join("/");
}

function isDirectory(path: string): boolean {
	return existsSync(path) && statSync(path).isDirectory();
}

/** 패턴들에 맞는 파일(패키지 기준 `/` 상대 경로). 없는 디렉터리는 건너뛴다. */
function filesOf(root: string, patterns: readonly string[]): string[] {
	const matches = globMatcher(patterns);
	const found = new Set<string>();
	for (const base of new Set(patterns.map(baseOf))) {
		const dir = resolve(root, base);
		if (!isDirectory(dir)) continue;
		for (const file of listFiles(dir)) {
			const path = relative(root, join(dir, file)).split(sep).join("/");
			if (matches(path)) found.add(path);
		}
	}
	return [...found];
}

/** `root`(패키지 폴더) 기준으로 config의 글로브를 풀어 화면과 부품 파일을 검사한다. 어느 쪽에도 안 맞는 파일은 본 체 않는다. */
export function checkTypeUsage(root: string, config: TypeUsageConfig): Problem[] {
	const excluded = globMatcher(config.exclude);
	const screens = new Set(filesOf(root, config.screens));
	const components = filesOf(root, config.components);
	const targets = [...new Set([...screens, ...components])].filter((f) => SCANNED.test(f) && !excluded(f)).sort();
	return targets.flatMap((file) => {
		const rules = RULES.filter((rule) => screens.has(file) || !rule.screensOnly);
		return readFileSync(join(root, file), "utf8")
			.split("\n")
			.flatMap((content, index): Problem[] => {
				return rules.flatMap((rule) => {
					const match = rule.pattern.exec(content);
					return match ? [{ file, line: index + 1, message: rule.message(match[0]) }] : [];
				});
			});
	});
}
