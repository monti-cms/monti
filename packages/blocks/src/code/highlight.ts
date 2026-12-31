import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { type BundledLanguage, bundledLanguages, bundledLanguagesInfo } from "shiki/langs";
import { type BundledTheme, bundledThemes } from "shiki/themes";
import { codeBlockSettings, DEFAULT_CODE_THEMES } from "./settings";
import type { CodeBlockConfig, CodeColors, CodeThemes, CodeToken } from "./types";
import { MAX_HIGHLIGHT_CHARS, MAX_HIGHLIGHT_LINE_CHARS } from "./values";

/** Shiki가 아는 언어의 이름이나 별칭인지. */
export const knownLanguage = (language: string): language is BundledLanguage =>
	Object.hasOwn(bundledLanguages, language);

const isTheme = (name: string): name is BundledTheme => Object.hasOwn(bundledThemes, name);

/** 언어의 표시 이름(`ts` → `TypeScript`). 모르는 언어는 적힌 그대로다. */
export function languageName(language: string): string {
	const found = bundledLanguagesInfo.find(({ id, aliases = [] }) => id === language || aliases.includes(language));
	return found?.name ?? language;
}

const isLoaded = (highlighter: HighlighterCore, language: string) =>
	highlighter.getLoadedLanguages().includes(language);

/** 하이라이터에 언어 하나를 불러온다. 모르는 언어면 `false`다. */
export async function loadLanguage(highlighter: HighlighterCore, language: string): Promise<boolean> {
	if (isLoaded(highlighter, language)) return true;
	if (!knownLanguage(language)) return false;
	await highlighter.loadLanguage(bundledLanguages[language]);
	return true;
}

type ThemedToken = ReturnType<HighlighterCore["codeToTokensWithThemes"]>[number][number];

function tokenOf({ content, variants: { light, dark } }: ThemedToken): CodeToken {
	const fontStyle = (light.fontStyle ?? 0) & 3;
	return {
		text: content,
		...(light.color ? { light: light.color } : {}),
		...(dark.color ? { dark: dark.color } : {}),
		...(fontStyle ? { fontStyle } : {}),
	};
}

const plainLines = (code: string): CodeToken[][] => code.split("\n").map((text) => (text === "" ? [] : [{ text }]));

/** 하이라이터로 코드를 색칠하는 함수들. */
export function colorsOf(highlighter: HighlighterCore, themes: CodeThemes): CodeColors {
	/** 지금 불러오는 언어들. */
	const loading = new Map<string, Promise<boolean>>();
	const has = (language: string | undefined) => language !== undefined && isLoaded(highlighter, language);
	const lines = (code: string, language: string | undefined) => {
		if (language === undefined || !has(language) || code.length > MAX_HIGHLIGHT_CHARS) return plainLines(code);
		return highlighter
			.codeToTokensWithThemes(code, {
				lang: language,
				themes: { ...themes },
				// Shiki는 이 길이인 줄부터 색칠하지 않는다.
				tokenizeMaxLineLength: MAX_HIGHLIGHT_LINE_CHARS + 1,
			})
			.map((line) => line.map(tokenOf));
	};
	const load = (language: string) => {
		const current = loading.get(language);
		if (current) return current;
		const started = loadLanguage(highlighter, language)
			.catch(() => false)
			.finally(() => loading.delete(language));
		loading.set(language, started);
		return started;
	};
	return { lines, has, load, themes };
}

const themeOr = (name: string, fallback: string) => (isTheme(name) ? name : fallback);

/** 이름의 테마를 불러오는 함수들. */
const themeLoaders = (names: readonly string[]) => names.filter(isTheme).map((name) => bundledThemes[name]);

/**
 * 사이트 설정의 테마 한 쌍으로 코드를 색칠하는 하이라이터를 연다. `lazy`면 언어를 미리 불러오지 않고 `load`를 부를 때 하나씩 불러온다.
 */
export async function codeHighlighter(
	config: CodeBlockConfig = {},
	{ lazy = false }: { lazy?: boolean } = {},
): Promise<CodeColors> {
	const settings = codeBlockSettings(config);
	const themes = {
		light: themeOr(settings.themes.light, DEFAULT_CODE_THEMES.light),
		dark: themeOr(settings.themes.dark, DEFAULT_CODE_THEMES.dark),
	};
	const languages = lazy ? [] : settings.languages.filter(knownLanguage);
	const highlighter = await createHighlighterCore({
		engine: createJavaScriptRegexEngine({ forgiving: true }),
		themes: themeLoaders([themes.light, themes.dark]),
		langs: languages.map((language) => bundledLanguages[language]),
	});
	return colorsOf(highlighter, themes);
}
