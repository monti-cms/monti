// 토큰을 만드는 순수 함수: JSON 원본을 평평하게 펴고, `{경로}` 참조를 풀고, CSS 글로 그린다.

export type Tree = { [key: string]: string | Tree };

/** CSS 변수 이름의 접두사. 사이트가 `:root`에서 `--monti-*`를 덮어쓰면 기본값을 이긴다(기본값은 명시도 0). */
export const PREFIX = "--monti-";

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

const block = (selector: string, lines: string[]): string =>
	`${selector} {\n${lines.map((l) => `\t${l}`).join("\n")}\n}\n`;

export const HEADER = (source: string) =>
	`/*\n * ${source}에서 scripts/build-tokens.ts가 만든다. 손으로 고치지 않는다.\n * 원본을 고친 뒤 \`pnpm --filter @monti-cms/shared-ui tokens:build\`를 돌린다.\n * 사이트는 :root나 .dark에서 --monti-* 를 덮어쓸 수 있다. 기본값은 :where()라 명시도가 0이다.\n */\n\n`;

/** 밝은 쪽 원본 → `:where(:root)` 블록 하나. */
export function renderBase(base: Map<string, string>): string {
	const lines = [...base].map(([path, value]) => `${cssName(path)}: ${value};`);
	return HEADER("tokens/base.json") + block(":where(:root)", lines);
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
		[...flatten(tree)].map(([name, value]) => `${PREFIX}${name}: ${toCssValue(value, base, `${where}.${name}`)};`);
	let css = HEADER("tokens/semantic.json");
	css += block(":where(:root)", ["color-scheme: light;", ...lines(sem.common, "common"), ...lines(sem.light, "light")]);
	css += "\n" + block(DARK, ["color-scheme: dark;", ...lines(sem.dark, "dark")]);
	// 어두운 쪽에서만 채움 단계(0 바탕, 1 카드, 2 떠 있는 면)가 입력칸·버튼·칩의 색을 바꾼다. 밝은 쪽은 단계마다 같다.
	for (const [level, tree] of Object.entries(sem["dark-level"])) {
		css += "\n" + block(`${DARK} [data-monti-level="${level}"]`, lines(tree, `dark-level.${level}`));
	}
	return css;
}

/** 풀어 쓴 값(토큰 이름 → 실제 값). 대비 검사와 `tokens.json`이 읽는다. */
export function resolveAll(sem: Semantic, base: Map<string, string>) {
	const lit = (tree: Tree, where: string) =>
		Object.fromEntries([...flatten(tree)].map(([name, value]) => [name, toLiteral(value, base, `${where}.${name}`)]));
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
