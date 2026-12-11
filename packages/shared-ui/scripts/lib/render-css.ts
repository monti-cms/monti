// TokenSet -> styles/tokens.css

import { aliasTarget, MODES, type Mode, SCALAR_GROUPS, SCALE_KINDS, type Token, type TokenSet } from "./tokens.ts";

const HEADER = `/*
 * Generated from tokens/tokens.json by scripts/build-tokens.ts. Do not edit by hand.
 * Change tokens.json and run \`pnpm --filter @monti-cms/shared-ui tokens:build\`.
 * A site overrides any \`--monti-*\` variable on \`:root\`, \`.dark\` or \`[data-theme="dark"]\`. The host's own tokens are left untouched.
 * Popups and menus are portaled to body, so the values apply to the whole document that contains the admin.
 * The defaults have zero specificity (\`:where()\`), so a site's override wins in any stylesheet order.
 */
`;

const SELECTORS: Record<Mode, string> = {
	light: ":where(html:has(.monti-admin))",
	dark: ':where(html:is(.dark, [data-theme="dark"]):has(.monti-admin))',
};

const LINE_WIDTH = 120;
const TAB_WIDTH = 2;

interface Declaration {
	cssVar: string;
	light: string;
	dark: string;
}

function cssValue(value: string): string {
	const target = aliasTarget(value);
	return target === null ? value : `var(--monti-${target})`;
}

function tokenDeclarations(tokens: readonly Token[]): Declaration[] {
	return tokens.map(({ cssVar, light, dark }) => ({ cssVar, light: cssValue(light), dark: cssValue(dark) }));
}

function plain(cssVar: string, value: string): Declaration {
	return { cssVar, light: value, dark: value };
}

function declarations(set: TokenSet): Declaration[] {
	const step = (kind: string, name: string): string => {
		const token = set.scale[kind as keyof typeof set.scale].find((t) => t.name === name);
		return `var(${token?.cssVar})`;
	};
	const text = set.text.flatMap(({ name, steps }) => [
		plain(`--monti-text-${name}-size`, step("size", steps.size)),
		plain(`--monti-text-${name}-line`, step("line", steps.line)),
		plain(`--monti-text-${name}-weight`, step("weight", steps.weight)),
		plain(`--monti-text-${name}-tracking`, step("tracking", steps.tracking)),
	]);
	const variants = set.variants.flatMap(({ name, steps }) => [
		...(steps.line ? [plain(`--monti-text-${name}-line`, step("line", steps.line))] : []),
		...(steps.family ? [plain(`--monti-text-${name}-family`, step("family", steps.family))] : []),
	]);
	return [
		...tokenDeclarations(set.color),
		...SCALAR_GROUPS.flatMap(({ id }) => tokenDeclarations(set.scalars[id])),
		...SCALE_KINDS.flatMap(({ id }) => tokenDeclarations(set.scale[id])),
		...text,
		...variants,
	];
}

/** Biome이 한 줄 너비(120)를 넘는 값을 다음 줄로 내리는 모양을 그대로 낸다. */
function line(cssVar: string, value: string): string {
	const oneLine = `\t${cssVar}: ${value};`;
	const width = oneLine.length + (TAB_WIDTH - 1);
	return width > LINE_WIDTH ? `\t${cssVar}:\n\t\t${value};` : oneLine;
}

function block(mode: Mode, list: readonly Declaration[]): string {
	const rows = list.map((d) => line(d.cssVar, d[mode]));
	return `${SELECTORS[mode]} {\n\tcolor-scheme: ${mode};\n${rows.join("\n")}\n}\n`;
}

export function renderCss(set: TokenSet): string {
	const all = declarations(set);
	const darkOnly = all.filter((d) => d.dark !== d.light);
	const [light, dark] = MODES;
	return `${HEADER}\n${block(light, all)}\n${block(dark, darkOnly)}`;
}
