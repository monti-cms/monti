import type { CodeBlockConfig, CodeBlockSettings, CodeLineEffectDefinition, CodeThemes } from "./types";
import { ANCHOR, COLLAPSE, EFFECT_NAME } from "./values";

/** 적지 않았을 때 쓰는 언어. */
export const DEFAULT_CODE_LANGUAGES: readonly string[] = Object.freeze([
	"ts",
	"tsx",
	"js",
	"jsx",
	"json",
	"bash",
	"html",
	"css",
	"scss",
	"python",
	"java",
	"kotlin",
	"go",
	"rust",
	"cpp",
	"csharp",
	"swift",
	"sql",
	"yaml",
	"toml",
	"graphql",
	"mdx",
	"vue",
	"svelte",
	"docker",
	"diff",
]);

/** 적지 않았을 때 쓰는 테마. */
export const DEFAULT_CODE_THEMES: Readonly<CodeThemes> = Object.freeze({ light: "github-light", dark: "github-dark" });

/** 늘 쓸 수 있는 줄 효과. */
export const CORE_LINE_EFFECTS: readonly Readonly<CodeLineEffectDefinition>[] = Object.freeze([
	Object.freeze({ name: "highlight", label: "강조" }),
	Object.freeze({ name: "focus", label: "초점" }),
	Object.freeze({ name: "plus", label: "추가" }),
	Object.freeze({ name: "minus", label: "삭제" }),
	Object.freeze({ name: "warning", label: "경고" }),
	Object.freeze({ name: "error", label: "오류" }),
]);

function checkName({ name }: CodeLineEffectDefinition): void {
	if (EFFECT_NAME.test(name) && name !== COLLAPSE && name !== ANCHOR) return;
	throw new Error(
		`줄 효과 이름 "${name}"을 쓸 수 없습니다: 영문 소문자로 시작해 소문자, 숫자, -만 쓰고 collapse와 anchor는 피하세요.`,
	);
}

/** 기본 효과에 사이트의 효과를 합친다. 이름이 같으면 그 자리에서 덮어쓰고, 새것은 뒤에 붙인다. */
function mergeEffects(added: readonly CodeLineEffectDefinition[]): CodeLineEffectDefinition[] {
	const byName = new Map([...CORE_LINE_EFFECTS, ...added].map((each) => [each.name, each]));
	return [...byName.values()];
}

/** 사이트의 설정에 기본값을 채운다. */
export function codeBlockSettings(config: CodeBlockConfig = {}): CodeBlockSettings {
	const { themes = DEFAULT_CODE_THEMES, languages = DEFAULT_CODE_LANGUAGES, tools = {} } = config;
	const { omitLineEffects = [], lineEffects = [] } = config;
	lineEffects.forEach(checkName);
	return {
		themes,
		languages: [...new Set(languages)],
		tools: {
			rules: tools.rules ?? true,
			fold: tools.fold ?? true,
			tooltip: tools.tooltip ?? true,
			textStyles: tools.textStyles ?? true,
			links: tools.links ?? true,
		},
		lineEffects: mergeEffects(lineEffects).map((each) => ({
			...each,
			offered: !omitLineEffects.includes(each.name),
		})),
	};
}
