// TokenSet -> src/tokens.generated.ts

import {
	MODES,
	resolveColors,
	SCALAR_GROUPS,
	SCALE_KINDS,
	type ScalarGroupId,
	type Token,
	type TokenSet,
} from "./tokens.ts";

const HEADER = `// generated from tokens/tokens.json by scripts/build-tokens.ts. Do not edit by hand.\n`;

/** 문자열 리터럴. 큰따옴표가 들어 있으면 Biome처럼 작은따옴표로 쓴다. */
const q = (text: string): string =>
	text.includes('"') && !text.includes("'") && !text.includes("\\") ? `'${text}'` : JSON.stringify(text);

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** 객체 하나를 한 키마다 한 줄로 쓴다. 값은 이미 직렬화된 조각. 키는 식별자가 아닐 때만 따옴표(Biome 모양). */
function object(rows: readonly (readonly [string, string])[], indent: number): string {
	const pad = "\t".repeat(indent + 1);
	const body = rows.map(([key, value]) => `${pad}${IDENTIFIER.test(key) ? key : q(key)}: ${value},\n`).join("");
	return `{\n${body}${"\t".repeat(indent)}}`;
}

const camel = (id: string): string => id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
const pascal = (id: string): string => camel(id).replace(/^./, (c) => c.toUpperCase());

function colorSource(set: TokenSet): string {
	const resolved = resolveColors(set.color);
	const rows = set.color.map((token): [string, string] => {
		const value = resolved.get(token.name);
		const inner = object(
			[
				["cssVar", q(token.cssVar)],
				["light", q(value?.light ?? "")],
				["dark", q(value?.dark ?? "")],
				["ai", String(token.ai)],
			],
			1,
		);
		return [token.name, inner];
	});
	const aiNames = set.color.filter((t) => t.ai).map((t) => t.name);
	return [
		`export const color = ${object(rows, 0)} as const;\n`,
		`export type ColorName = keyof typeof color;\n`,
		`export const AI_COLOR_NAMES = [${aiNames.map(q).join(", ")}] as const;\n`,
		`export type AiColorName = (typeof AI_COLOR_NAMES)[number];\n`,
	].join("\n");
}

function scalarSource(id: ScalarGroupId, tokens: readonly Token[]): string {
	const modal = tokens.some((t) => t.light !== t.dark);
	const value = (t: Token): string =>
		modal
			? object(
					[
						["light", q(t.light)],
						["dark", q(t.dark)],
					],
					1,
				)
			: q(t.light);
	const rows = tokens.map((t): [string, string] => [t.name, value(t)]);
	const name = camel(id);
	return `export const ${name} = ${object(rows, 0)} as const;\nexport type ${pascal(id)}Name = keyof typeof ${name};\n`;
}

function textSource(set: TokenSet): string {
	const rows = set.text.map((t): [string, string] => [
		t.name,
		object(
			[
				["size", q(t.size)],
				["line", q(t.line)],
				["weight", String(t.weight)],
				["tracking", q(t.tracking)],
				["family", q(t.family)],
			],
			1,
		),
	]);
	return `export const text = ${object(rows, 0)} as const;\nexport type TextName = keyof typeof text;\n`;
}

function fontSource(set: TokenSet): string {
	const rows = set.scale.family.map((t): [string, string] => [t.name, q(t.light)]);
	return `export const font = ${object(rows, 0)} as const;\n`;
}

function scaleSource(set: TokenSet): string {
	const rows = SCALE_KINDS.map(({ id }): [string, string] => {
		const steps = set.scale[id].map((t): [string, string] => [t.name, id === "weight" ? t.light : q(t.light)]);
		return [id, object(steps, 1)];
	});
	return `/** The primitive typography scale the roles are built from. Screens use the roles, not these. */\nexport const fontScale = ${object(rows, 0)} as const;\n`;
}

function variantSource(set: TokenSet): string {
	const rows = set.variants.map((v): [string, string] => [
		v.name,
		object(
			[
				...(v.line === undefined ? [] : [["line", q(v.line)] as const]),
				...(v.family === undefined ? [] : [["family", q(v.family)] as const]),
			],
			1,
		),
	]);
	return `export const textVariant = ${object(rows, 0)} as const;\nexport type TextVariantName = keyof typeof textVariant;\n`;
}

function tokenVarSource(set: TokenSet): string {
	const all = [...set.color, ...Object.values(set.scalars).flat(), ...Object.values(set.scale).flat()].map(
		(t) => t.cssVar,
	);
	const roles = set.text.flatMap((t) =>
		["size", "line", "weight", "tracking"].map((p) => `--monti-text-${t.name}-${p}`),
	);
	const variants = set.variants.flatMap((v) =>
		[...(v.line === undefined ? [] : ["line"]), ...(v.family === undefined ? [] : ["family"])].map(
			(p) => `--monti-text-${v.name}-${p}`,
		),
	);
	return `/** Every CSS variable the tokens define. */\nexport type TokenName =\n${[...all, ...roles, ...variants].map((name) => `\t| ${q(name)}`).join("\n")};\n`;
}

export function renderTs(set: TokenSet): string {
	const parts = [
		`export const THEMES = [${MODES.map(q).join(", ")}] as const;\nexport type Theme = (typeof THEMES)[number];\n`,
		colorSource(set),
		...SCALAR_GROUPS.map(({ id }) => scalarSource(id, set.scalars[id])),
		scaleSource(set),
		textSource(set),
		variantSource(set),
		fontSource(set),
		tokenVarSource(set),
	];
	return `${HEADER}\n${parts.join("\n")}`;
}
