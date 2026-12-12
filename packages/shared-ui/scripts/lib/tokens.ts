// 토큰을 만드는 순수 함수: JSON 원본을 평평하게 펴고, `{경로}` 참조를 풀고, CSS 글로 그린다.

export type Tree = { [key: string]: string | Tree };

/** CSS 변수 이름의 접두사. 사이트가 `:root`에서 `--monti-*`를 덮어쓰면 기본값을 이긴다(기본값은 명시도 0). */
const PREFIX = "--monti-";

/** `{ a: { b: "x" } }` → `Map { "a.b" => "x" }`. `$`로 시작하는 키(설명)는 건너뛴다. */
export function flatten(tree: Tree, path: string[] = [], out = new Map<string, string>()): Map<string, string> {
	for (const [key, value] of Object.entries(tree)) {
		if (key.startsWith("$")) continue;
		if (typeof value === "string") out.set([...path, key].join("."), value);
		else flatten(value, [...path, key], out);
	}
	return out;
}

/** `palette.light.ink` → `--monti-palette-light-ink` */
export const cssName = (path: string): string => PREFIX + path.replaceAll(".", "-");

const REF = /\{([A-Za-z0-9_.-]+)\}/g;

/** 값 속 `{경로}`를 `var(--monti-경로)`로 바꾼다. 원본에 없는 경로면 던진다. */
export function toCssValue(value: string, base: Map<string, string>, where: string): string {
	return value.replace(REF, (_all, path: string) => {
		if (!base.has(path)) throw new Error(`${where}: 원본에 없는 토큰 {${path}}`);
		return `var(${cssName(path)})`;
	});
}

/** 값 속 `{경로}`를 원본의 실제 값으로 바꾼다(대비 검사와 tokens.json용). */
export function toLiteral(value: string, base: Map<string, string>, where: string): string {
	return value.replace(REF, (_all, path: string) => {
		const found = base.get(path);
		if (found === undefined) throw new Error(`${where}: 원본에 없는 토큰 {${path}}`);
		return toLiteral(found, base, where);
	});
}

/** biome가 16진 색을 소문자로 고치므로 처음부터 소문자로 쓴다(그래야 --check가 안정적이다). */
const lower = (css: string): string => css.replace(/#[0-9A-Fa-f]{3,8}\b/g, (hex) => hex.toLowerCase());

const block = (selector: string, lines: string[]): string =>
	`${selector} {\n${lines.map((l) => (l === "" ? "" : `\t${l}`)).join("\n")}\n}\n`;

export const HEADER = (source: string) =>
	`/*\n * ${source}에서 scripts/build-tokens.ts가 만든다. 손으로 고치지 않는다.\n * 원본을 고친 뒤 \`pnpm --filter @monti-cms/shared-ui tokens:build\`를 돌린다.\n * 사이트는 :root나 .dark에서 --monti-* 를 덮어쓸 수 있다. 기본값은 :where()라 명시도가 0이다.\n */\n\n`;

/** 밝은 쪽 원본 → `:where(:root)` 블록 하나. */
export function renderBase(base: Map<string, string>): string {
	const lines = [...base].map(([path, value]) => `${cssName(path)}: ${value};`);
	return lower(HEADER("tokens/base.json") + block(":where(:root)", lines));
}

export type Semantic = {
	common: Tree;
	light: Tree;
	dark: Tree;
	"dark-level": { [level: string]: Tree };
};

const DARK = ':where(.dark, [data-theme="dark"])';

export function renderSemantic(sem: Semantic, base: Map<string, string>): string {
	const lines = (tree: Tree, where: string) =>
		[...flatten(tree)].map(([name, value]) => {
			const variable = `${PREFIX}${name.replaceAll(".", "-")}`;
			const css = toCssValue(value, base, `${where}.${name}`);
			// 의미 토큰이 같은 이름의 원본 토큰을 가리키면 변수가 자기 자신을 가리켜 값이 사라진다.
			if (css === `var(${variable})`) throw new Error(`${where}.${name}: 자기 자신을 가리킨다`);
			return `${variable}: ${css};`;
		});
	let css = HEADER("tokens/semantic.json");
	css += block(":where(:root)", ["color-scheme: light;", ...lines(sem.common, "common"), ...lines(sem.light, "light")]);
	css += `\n${block(DARK, ["color-scheme: dark;", ...lines(sem.dark, "dark")])}`;
	// 어두운 쪽에서만 채움 단계(0 바탕, 1 카드, 2 떠 있는 면)가 입력칸·버튼·칩의 색을 바꾼다. 밝은 쪽은 단계마다 같다.
	for (const [level, tree] of Object.entries(sem["dark-level"])) {
		css += `\n${block(`${DARK} [data-monti-level="${level}"]`, lines(tree, `dark-level.${level}`))}`;
	}
	return lower(css);
}

/** 풀어 쓴 값(토큰 이름 → 실제 값). 대비 검사와 `tokens.json`이 읽는다. */
export function resolveAll(sem: Semantic, base: Map<string, string>) {
	const lit = (tree: Tree, where: string) =>
		Object.fromEntries(
			[...flatten(tree)].map(([name, value]) => [
				name.replaceAll(".", "-"),
				toLiteral(value, base, `${where}.${name}`),
			]),
		);
	return {
		base: Object.fromEntries(base),
		semantic: {
			common: lit(sem.common, "common"),
			light: lit(sem.light, "light"),
			dark: lit(sem.dark, "dark"),
			darkLevel: Object.fromEntries(Object.entries(sem["dark-level"]).map(([k, t]) => [k, lit(t, `dark-level.${k}`)])),
		},
	};
}

/**
 * Tailwind v4 테마(`styles/theme.css`)를 만든다. 표준 Tailwind 유틸리티(`h-8`, `px-3`, `gap-2`, `text-sm`)는 그대로 쓰고,
 * 색·모서리·그림자·글꼴만 Monti 토큰(`var(--monti-*)`)으로 바꾼다.
 * - 색은 `--color-*: initial`로 기본 팔레트를 끄고 Monti 의미 토큰만 연다. 그래서 `bg-blue-500`, `bg-muted`가 아닌 shadcn 이름(`bg-background`)은 만들어지지 않는다.
 * - `@theme inline`을 써야 `[data-theme="dark"]`·`[data-monti-level]`·외부 `:root` 덮어쓰기가 실시간 상속된다.
 */
export function renderTailwindTheme(sem: Semantic): string {
	const colorKeys = Object.keys(sem.light).filter((key) => !key.startsWith("shadow-") && key !== "focus-ring");
	const commonFlat = flatten(sem.common);
	const radiusKeys = [...commonFlat.keys()].filter((k) => k.startsWith("radius."));
	const textStyles = Object.keys((sem.common.text as Tree | undefined) ?? {});

	const lines: string[] = [
		"/* 기본 팔레트·모서리·그림자를 끄고 Monti 토큰만 노출한다. 간격·글자 크기·굵기는 Tailwind 기본을 쓴다. */",
		"--color-*: initial;",
		"--radius-*: initial;",
		"--shadow-*: initial;",
		"--font-serif: initial;",
		"",
		"/* 색상 */",
		"--color-transparent: transparent;",
		"--color-current: currentcolor;",
		...colorKeys.map((key) => `--color-${key}: var(${PREFIX}${key});`),
		"",
		"/* 모서리 */",
		...radiusKeys.map((key) => {
			const name = key.slice("radius.".length);
			return `--radius-${name}: var(${PREFIX}radius-${name});`;
		}),
		"--radius-full: var(--monti-radius-full);",
		"",
		"/* 그림자 */",
		"--shadow-1: var(--monti-shadow-1);",
		"--shadow-2: var(--monti-shadow-2);",
		"",
		"/* 글꼴 · Monti 글자 단계 (색상 토큰 --color-label/--color-chip과 겹치지 않게 type-* 접두사를 쓴다) */",
		"--font-sans: var(--monti-font-sans);",
		"--font-mono: var(--monti-font-mono);",
		...textStyles.flatMap((style) => [
			`--text-type-${style}: var(--monti-text-${style}-size);`,
			`--text-type-${style}--line-height: var(--monti-text-${style}-line);`,
			`--text-type-${style}--font-weight: var(--monti-text-${style}-weight);`,
		]),
	];

	const base =
		"@layer base {\n" +
		"\t* {\n\t\t@apply border-border;\n\t}\n\n" +
		"\tbody {\n\t\t@apply bg-surface-0 font-sans text-ink antialiased;\n\t}\n" +
		"}\n";

	return (
		HEADER("tokens/*.json") +
		'@import "./tokens.css";\n' +
		'@import "tailwindcss";\n' +
		'@import "tw-animate-css";\n\n' +
		"/* 이 테마를 가져오는 쪽(packages/ui, admin)도 shared-ui 부품의 클래스를 만들도록 소스를 함께 훑는다. */\n" +
		'@source "../src";\n\n' +
		'@custom-variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *));\n\n' +
		block("@theme inline", lines) +
		"\n" +
		base
	);
}
