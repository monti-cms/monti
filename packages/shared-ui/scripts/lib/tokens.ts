// tokens/tokens.json을 읽어 검증하고, 별칭을 풀어 주는 순수 함수들.

export const MODES = ["light", "dark"] as const;
export type Mode = (typeof MODES)[number];

/** 이름이 `ai`를 한 토막으로 가진 토큰(ai-3, fg-ai, bg-ai-muted)은 AI 색이다. */
const AI_NAME = /(?:^|-)ai(?:-|$)/;

/** 값이 하나인 묶음. 키는 json의 묶음 이름, css는 변수 이름 앞머리. */
export const SCALAR_GROUPS = [
	{ id: "space", css: "space-" },
	{ id: "radius", css: "radius-" },
	{ id: "height", css: "height-" },
	{ id: "width", css: "width-" },
	{ id: "icon-size", css: "size-icon-" },
	{ id: "duration", css: "duration-" },
	{ id: "ease", css: "ease-" },
	{ id: "shadow", css: "shadow-" },
] as const;
export type ScalarGroupId = (typeof SCALAR_GROUPS)[number]["id"];

export interface Token {
	name: string;
	cssVar: string;
	/** 모드별 원본 값. 색의 별칭은 `{gray-1}` 그대로. */
	light: string;
	dark: string;
	description: string;
	/** json에 `$extensions.monti.ai`로 적힌 값. */
	ai: boolean;
}

/** 글자 기본 눈금의 종류. 키는 json `font-scale`의 하위 묶음 이름이자 별칭 앞머리, css는 변수 이름 앞머리. */
export const SCALE_KINDS = [
	{ id: "size", css: "font-size-" },
	{ id: "line", css: "font-line-" },
	{ id: "weight", css: "font-weight-" },
	{ id: "tracking", css: "font-tracking-" },
	{ id: "family", css: "font-" },
] as const;
type ScaleKind = (typeof SCALE_KINDS)[number]["id"];
type Scale = Record<ScaleKind, Token[]>;

interface TextRole {
	name: string;
	description: string;
	/** 풀어 쓴 값. */
	size: string;
	line: string;
	weight: number;
	tracking: string;
	/** 가족 단계 이름(sans, mono). */
	family: string;
	/** 가리키는 눈금 단계 이름(14, 20, 400, normal, sans). */
	steps: Record<ScaleKind, string>;
}

/** 역할 위에 얹는 이름 붙은 변형. `line`과 `family`만 바꿀 수 있다. */
interface TextVariant {
	name: string;
	description: string;
	line?: string;
	family?: string;
	steps: Partial<Record<"line" | "family", string>>;
}

export interface TokenSet {
	/** 팔레트 다음 의미 토큰 순서. */
	color: Token[];
	scalars: Record<ScalarGroupId, Token[]>;
	scale: Scale;
	text: TextRole[];
	variants: TextVariant[];
}

export interface Problem {
	file: string;
	line: number;
	message: string;
}

type Json = Record<string, unknown>;

function isAiName(name: string): boolean {
	return AI_NAME.test(name);
}

function asObject(value: unknown, where: string): Json {
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${where}: 객체여야 합니다`);
	return value as Json;
}

function asString(value: unknown, where: string): string {
	if (typeof value !== "string") throw new Error(`${where}: 문자열이어야 합니다`);
	return value;
}

function entriesOf(group: Json, where: string): [string, Json][] {
	return Object.entries(group)
		.filter(([key]) => !key.startsWith("$"))
		.map(([key, value]) => [key, asObject(value, `${where}.${key}`)]);
}

function modeValues(raw: unknown, where: string): { light: string; dark: string } {
	if (typeof raw === "string") return { light: raw, dark: raw };
	const modes = asObject(raw, `${where}.$value`);
	const [light, dark] = MODES.map((mode) => {
		if (modes[mode] === undefined) throw new Error(`${where}: ${mode} 값이 없습니다`);
		return asString(modes[mode], `${where}.$value.${mode}`);
	});
	return { light: light as string, dark: dark as string };
}

function readToken(name: string, cssVar: string, raw: Json, where: string): Token {
	if (raw.$value === undefined) throw new Error(`${where}: $value가 없습니다`);
	const monti = (raw.$extensions as { monti?: { ai?: unknown } } | undefined)?.monti;
	return {
		name,
		cssVar,
		...modeValues(raw.$value, where),
		description: asString(raw.$description ?? "", `${where}.$description`),
		ai: monti?.ai === true,
	};
}

function readGroup(group: Json, where: string, cssPrefix: string): Token[] {
	return entriesOf(group, where).map(([name, raw]) =>
		readToken(name, `--monti-${cssPrefix}${name}`, raw, `${where}.${name}`),
	);
}

function readScale(group: Json): Scale {
	return Object.fromEntries(
		SCALE_KINDS.map(({ id, css }) => {
			const where = `font-scale.${id}`;
			// weight는 숫자 $value라 문자열로 바꿔 같은 읽기 길을 탄다.
			const raw = Object.fromEntries(
				entriesOf(asObject(group[id], where), where).map(([name, token]) => [
					name,
					{ ...token, $value: typeof token.$value === "number" ? String(token.$value) : token.$value },
				]),
			);
			return [id, readGroup(raw, where, css)];
		}),
	) as Scale;
}

/** 역할과 변형이 눈금 단계를 가리키는 별칭 `{size.14}`를 풀어 단계 이름을 돌려준다. 없는 단계는 던진다. */
function stepOf(scale: Scale, kind: ScaleKind, value: unknown, where: string): { name: string; token: Token } {
	const ref = aliasTarget(asString(value, where));
	if (ref === null) throw new Error(`${where}: 눈금 단계를 가리키는 별칭 {${kind}.<단계>}여야 합니다`);
	const name = ref.startsWith(`${kind}.`) ? ref.slice(kind.length + 1) : null;
	const token = scale[kind].find((t) => t.name === name);
	if (name === null || !token) throw new Error(`${where}: 없는 눈금 단계 {${ref}}`);
	return { name, token };
}

function readText(group: Json, scale: Scale): TextRole[] {
	return entriesOf(group, "text").map(([name, raw]) => {
		const where = `text.${name}`;
		const value = asObject(raw.$value, `${where}.$value`);
		const [size, line, weight, tracking, family] = SCALE_KINDS.map(({ id }) =>
			stepOf(scale, id, value[id], `${where}.$value.${id}`),
		) as [Step, Step, Step, Step, Step];
		return {
			name,
			description: asString(raw.$description ?? "", `${where}.$description`),
			size: size.token.light,
			line: line.token.light,
			weight: Number(weight.token.light),
			tracking: tracking.token.light,
			family: family.name,
			steps: { size: size.name, line: line.name, weight: weight.name, tracking: tracking.name, family: family.name },
		};
	});
}

type Step = ReturnType<typeof stepOf>;

function readVariants(group: Json, scale: Scale): TextVariant[] {
	return entriesOf(group, "text-variant").map(([name, raw]) => {
		const where = `text-variant.${name}`;
		const value = asObject(raw.$value, `${where}.$value`);
		const variant: TextVariant = {
			name,
			description: asString(raw.$description ?? "", `${where}.$description`),
			steps: {},
		};
		for (const key of Object.keys(value)) {
			if (key !== "line" && key !== "family")
				throw new Error(`${where}.$value.${key}: 변형은 line과 family만 바꿀 수 있습니다`);
			const step = stepOf(scale, key, value[key], `${where}.$value.${key}`);
			variant.steps[key] = step.name;
			variant[key] = key === "line" ? step.token.light : step.name;
		}
		return variant;
	});
}

const ALIAS = /^\{([^{}]+)\}$/;

export function aliasTarget(value: string): string | null {
	return ALIAS.exec(value)?.[1] ?? null;
}

function rejectDuplicates(set: TokenSet): void {
	const seen = new Set<string>();
	const all = [...set.color, ...Object.values(set.scalars).flat(), ...Object.values(set.scale).flat()];
	const vars = [
		...all.map((t) => t.cssVar),
		...set.text.map((t) => `--monti-text-${t.name}`),
		...set.variants.map((t) => `--monti-text-${t.name}`),
	];
	for (const cssVar of vars) {
		if (seen.has(cssVar)) throw new Error(`중복된 토큰 이름: ${cssVar}`);
		seen.add(cssVar);
	}
	const names = new Set<string>();
	for (const { name } of set.color) {
		if (names.has(name)) throw new Error(`중복된 색 이름: ${name}`);
		names.add(name);
	}
}

/** 색 토큰의 모드별 최종 값(별칭을 끝까지 푼 값). 알 수 없는 별칭과 순환은 던진다. */
export function resolveColors(color: readonly Token[]): Map<string, { light: string; dark: string }> {
	const byName = new Map(color.map((token) => [token.name, token]));
	const resolve = (name: string, mode: Mode, path: readonly string[]): string => {
		const token = byName.get(name);
		if (!token) throw new Error(`알 수 없는 별칭: {${name}} (${path.at(-1) ?? "?"}에서 씀)`);
		if (path.includes(name)) throw new Error(`별칭 순환: ${[...path, name].join(" -> ")}`);
		const target = aliasTarget(token[mode]);
		return target === null ? token[mode] : resolve(target, mode, [...path, name]);
	};
	return new Map(
		color.map((t) => [t.name, { light: resolve(t.name, "light", []), dark: resolve(t.name, "dark", []) }]),
	);
}

function rejectAliasesOutsideColor(set: TokenSet): void {
	const others = [...Object.values(set.scalars).flat(), ...Object.values(set.scale).flat()];
	const alias = others.find((t) => aliasTarget(t.light) !== null || aliasTarget(t.dark) !== null);
	if (alias) throw new Error(`${alias.name}: 별칭은 색 토큰에만 쓸 수 있습니다`);
}

/** json 내용(이미 JSON.parse한 값)을 읽어 검증한다. */
export function parseTokens(raw: unknown): TokenSet {
	const root = asObject(raw, "tokens");
	const color = asObject(root.color, "color");
	const palette = readGroup(asObject(color.palette, "color.palette"), "color.palette", "");
	const semantic = readGroup(asObject(color.semantic, "color.semantic"), "color.semantic", "");
	const scalars = Object.fromEntries(
		SCALAR_GROUPS.map(({ id, css }) => [id, readGroup(asObject(root[id], id), id, css)]),
	) as Record<ScalarGroupId, Token[]>;
	const scale = readScale(asObject(root["font-scale"], "font-scale"));
	const set: TokenSet = {
		color: [...palette, ...semantic],
		scalars,
		scale,
		text: readText(asObject(root.text, "text"), scale),
		variants: readVariants(asObject(root["text-variant"], "text-variant"), scale),
	};
	rejectDuplicates(set);
	rejectAliasesOutsideColor(set);
	resolveColors(set.color);
	return set;
}

/** 이름이 AI 색이거나, 별칭으로 (끝까지 따라가) AI 색에 닿는 토큰인가. */
function reachesAi(color: readonly Token[]): Map<string, boolean> {
	const byName = new Map(color.map((token) => [token.name, token]));
	const reaches = (name: string, seen: ReadonlySet<string>): boolean => {
		const token = byName.get(name);
		if (!token || seen.has(name)) return false;
		if (isAiName(name)) return true;
		return [token.light, token.dark].some((value) => {
			const target = aliasTarget(value);
			return target !== null && reaches(target, new Set([...seen, name]));
		});
	};
	return new Map(color.map((t) => [t.name, reaches(t.name, new Set())]));
}

/** `ai` 표시는 AI 색(이름 또는 별칭 기준)에만, 그리고 AI 색 모두에 있어야 한다. */
export function aiFlagProblems(set: TokenSet, file: string, lineOf: (name: string) => number): Problem[] {
	const reaches = reachesAi(set.color);
	return set.color.flatMap((token): Problem[] => {
		const expected = reaches.get(token.name) === true;
		if (token.ai === expected) return [];
		const message = expected
			? `${token.name}: AI 색이거나 AI 색을 가리키는데 $extensions.monti.ai 표시가 없습니다`
			: `${token.name}: AI 색이 아닌데 $extensions.monti.ai 표시가 있습니다`;
		return [{ file, line: lineOf(token.name), message }];
	});
}
