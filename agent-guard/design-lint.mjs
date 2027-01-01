// 관리자 앱(`packages/admin/src`)의 정적 디자인 린트.
//
// `packages/admin/src`에서는 배경(`bg-*`) · 테두리(`border*`) · 모서리(`rounded*`) · 고리(`ring*`) · 그림자(`shadow*`) ·
// 상태 막(`state-layer`) · 흐림(`backdrop-blur*`) · 색상 투명도(`/NN`) · 줄 높이(`leading-*`) · 자간(`tracking-*`) 등
// 직접 페인팅 유틸리티와 `data-monti-surface`, 페인팅 인라인 `style`, 임의 CSS 파일 추가를 전면 차단해
// 모든 시각 부품을 `@monti-cms/ui`로 강제한다.
// 또한 임의 값(`[...]`), 생 HTML 컨트롤, CSS 생 색상, 지운 토큰 이름, 원본(Base) 토큰 외부 참조,
// 제멋대로 만든 그라데이션 · 마스크 · 그림자와 떠 있는 판의 z-index도 함께 차단한다.
//
//   checkDesignLint(root) → 위반 메시지 목록(빈 배열이면 통과).

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const ADMIN_SRC_DIRS = [
	"packages/admin/src",
	"packages/revisions/src/admin",
	"packages/inbox/src/admin",
	"packages/ai/src/admin",
	"packages/seo/src/admin",
	"packages/mdx/src/admin",
];
const TS_FILE = /\.(?:ts|tsx)$/;
const IGNORED_PATH = /(?:^|\/)fixtures\/|\.(?:test|spec|browser\.test|stories)\.(?:ts|tsx)$/;

const CLASS_HELPER_CALLS = new Set(["cn", "clsx", "twMerge", "cva"]);

// 지운 토큰 이름을 찾는 곳: 클래스 문자열이 상수 · 주석 · CSS 어디에 있든 글자 그대로 훑는다.
const REMOVED_TOKEN_DIRS = [
	"packages/admin/src",
	"packages/revisions/src/admin",
	"packages/inbox/src/admin",
	"packages/ai/src/admin",
	"packages/seo/src/admin",
	"packages/mdx/src/admin",
	"packages/ui/src",
	"packages/ui/styles",
	"packages/ui/.storybook",
];
const REMOVED_TOKEN_FILE = /\.(?:ts|tsx|css|mdx)$/;
const COLOR_PREFIX =
	"(?:text|bg|border(?:-[trblxyse])?|ring(?:-offset)?|inset-ring|fill|stroke|decoration|outline|divide|caret|from|via|to|accent|placeholder)";

// [찾을 이름, 대신 쓸 것]. 앞뒤가 다른 이름의 일부(`text-type-label`, `rounded-control`)면 걸리지 않는다.
const REMOVED_TOKENS = [
	[
		/(?<![\w-])rounded(?:-[trblse]{1,2})?-(?:xs|sm|md|lg|xl|2xl|3xl|4xl)(?![\w-])/g,
		"`rounded-mark` · `rounded-control` · `rounded-block` · `rounded-around-*` · `rounded-inside-*`",
	],
	[/--radius-(?:xs|sm|md|lg|xl|2xl|3xl|4xl)(?![\w-])/g, "`--radius-mark` · `--radius-control` · `--radius-block`"],
	[/--monti-radius-[\w-]+/g, "`--monti-corner-mark` · `--monti-corner-control` · `--monti-corner-block`"],
	[/--monti-(?:gray|rose)-[\w-]+/g, "`--monti-sand-*` · `--monti-navy-*`을 가리키는 쓰임새 토큰"],
	[
		/(?<![\w-])shadow-(?:1|2|card|cta)(?![\w-])|--monti-shadow-(?:1|2|card|cta)(?![\w-])/g,
		"`shadow-float`(떠 있는 면만) 또는 그림자 없음",
	],
	[/primary-soft[\w-]*/g, "`selected` · `row-selected`"],
	[
		/(?<![\w-])(?:bg-hover|(?:bg|fill|text|border)-(?:primary|brand)-hover|--monti-(?:hover|primary-hover|brand-hover))(?![\w-])/g,
		"`state-layer`(마우스 올림 · 누름을 함께 그리는 클래스)",
	],
	[/status-[a-z-]+-bg(?![\w-])/g, "배경 없이 `text-status-*`"],
	[/(?<![\w-])[\w-]*surface-(?:0|1|2|subtle)(?![\w-])/g, "`frame` · `block` · `popover`"],
	[/data-monti-level/g, '`data-monti-surface="frame|block|popover"`'],
	[
		new RegExp(
			`(?<![\\w-])${COLOR_PREFIX}-(?:label|muted|border|divider|control-ring|segment-active|brand-eye|danger-hover)(?![\\w-])`,
			"g",
		),
		"`ink-soft` · `line` · `line-soft` · `line-strong` · `selected`",
	],
	[
		/--monti-(?:label|muted|border|divider|control-ring|segment-active|brand-eye|danger-hover)(?![\w-])/g,
		"`--monti-ink-soft` · `--monti-line` · `--monti-line-soft` · `--monti-line-strong` · `--monti-selected`",
	],
	[
		/(?<![\w-])(?:bg|text|border|ring|fill)-row-stripe(?![\w-])|--(?:color|monti)-row-stripe(?![\w-])/g,
		"줄무늬 없음(가리킨 줄은 `row-hover`, 고른 줄은 `row-selected`)",
	],
];

// 원본(Base) 토큰: `theme.css` 안에서만 참조하고 화면·부품 코드에서 직접 쓰지 못하게 차단한다.
// 지운 토큰(`gray-*`, `rose-*`, `shadow-*`, `surface-*`)은 REMOVED_TOKENS에서 따로 안내하므로 중복 경고를 피한다.
const BASE_TOKEN =
	/(?<![\w-])--monti-(?:font-(?:size|line|weight)|(?!(?:gray|rose|shadow|surface)-)[a-z]+)-\d+(?![\w-])/g;
const BASE_TOKEN_EXEMPT = "packages/ui/styles/theme.css";

// 3층 Component(부품 전용 예외) 토큰: `theme.css`와 각 담당 부품 파일 밖에서 쓰지 못하게 차단한다.
const COMPONENT_TOKEN_RULES = [
	[
		new RegExp(
			`(?<![\\w-])(?:${COLOR_PREFIX}-row-(?:hover|selected)|--(?:color|monti)-row-(?:hover|selected))(?![\\w-])`,
			"g",
		),
		new Set([BASE_TOKEN_EXEMPT, "packages/ui/src/components/ui/table.tsx"]),
		"표(`table.tsx`) 전용",
		"`state-layer` · `bg-selected` · `bg-fill` 같은 2층 Semantic 토큰",
	],
	[
		new RegExp(`(?<![\\w-])(?:${COLOR_PREFIX}-thumb|--(?:color|monti)-thumb)(?![\\w-])`, "g"),
		new Set([BASE_TOKEN_EXEMPT, "packages/ui/src/components/ui/switch.tsx"]),
		"스위치(`switch.tsx`) 전용",
		"2층 Semantic 토큰",
	],
	[
		new RegExp(
			`(?<![\\w-])(?:${COLOR_PREFIX}-ai-(?:text|soft|fill)|--(?:color|monti)-ai-(?:text|soft|fill))(?![\\w-])`,
			"g",
		),
		new Set([
			BASE_TOKEN_EXEMPT,
			"packages/ui/src/components/ui/proposal.tsx",
			"packages/ui/src/patterns/proposal-card.tsx",
			"packages/ui/src/patterns/suggestion.tsx",
			"packages/ui/src/primitives/file-row.tsx",
			"packages/ui/src/components/ui/multi-select.tsx",
		]),
		"AI 본문 제안 부품 전용",
		"2층 Semantic 토큰",
	],
];

// 흐림과 그림자: 곡선과 값은 `theme.css`에 하나씩만 둔다. [찾을 글자, 무엇, 대신 쓸 것].
const FADES = "`fade-bottom-*` · `fade-end-*` · `scroll-fade-bottom` · `scroll-fade-end`";
const ONE_SHADOW = "`shadow-float`(떠 있는 면만) 또는 그림자 없음";
const CLASS_REST = "[^\\s\"'`]";
const VISUAL_EFFECTS = [
	[
		new RegExp(
			`(?<![\\w-])-?(?:bg-(?:linear|radial|conic|gradient)-${CLASS_REST}+|bg-(?:radial|conic)(?![\\w-])|mask-(?:linear|radial|conic|[trblxy])-${CLASS_REST}+|mask-\\[${CLASS_REST}*)`,
			"g",
		),
		"그라데이션 · 마스크 클래스",
		FADES,
	],
	// 지운 이름(`shadow-card` 등)은 REMOVED_TOKENS가 안내한다.
	[
		new RegExp(
			`(?<![\\w-])(?:(?:inset|drop|text)-shadow-[\\w[(]${CLASS_REST}*|shadow-(?!(?:float|1|2|card|cta)(?![\\w-]))[\\w[(]${CLASS_REST}*)`,
			"g",
		),
		"그림자 클래스",
		ONE_SHADOW,
	],
	[/(?<![\w-])(?:repeating-)?(?:linear|radial|conic)-gradient\(/g, "그라데이션", FADES],
	[/(?<![\w-])(?:-webkit-)?(?:mask|mask-image|maskImage)\s*:/g, "마스크", FADES],
	[/(?<![\w-])(?:box-shadow\s*:|boxShadow\s*:|drop-shadow\()/g, "그림자", ONE_SHADOW],
];

// `body`에 붙는 판은 나중에 열린 것이 위에 선다. z-index를 주면 Base UI의 투명 막이 그 아래로 깔려 바깥 누름이 화면까지 간다.
const PORTAL_FILE = /^packages\/ui\/src\//;
const PORTAL_USE = /Primitive\.Portal\b/;
const PORTAL_Z = /(?<![\w-])z-(?:40|50)(?![\w-])/g;

// 구조 크기(`w-`, `max-w-`, `grid-cols-` 등)는 허용하고, 디자인 토큰 영역의 임의 값만 차단한다. 그림자는 VISUAL_EFFECTS가 본다.
const BLOCKED_ARBITRARY_PREFIX =
	/^-?(?:bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|decoration|accent|caret|divide|placeholder|rounded(?:-[trblse]{1,2})?|z|leading|tracking|font|p[trblxyse]?|m[trblxyse]?|gap(?:-[xy])?|space-[xy])-\[(.+)\]$/;

// `packages/admin/src`에서 전면 차단할 직접 페인팅 · 타이포 덮어쓰기 유틸리티.
// 모든 시각 표면(배경 · 테두리 · 모서리 · 고리 · 구분선 · 그림자 · 상태 막 · 흐림)과 행간/자간은 `@monti-cms/ui` 부품이 소유한다.
// `border-width`는 `getComputedStyle` CSS 속성 이름(`title-caret.ts`)이므로 제외한다.
const ADMIN_PAINTING_CLASS =
	/^(?:bg-.+|border(?:-(?!width$)[\w-[\]()/%.]+)?|rounded(?:-[\w-[\]()/%.]+)?|(?:inset-)?ring(?:-[\w-[\]()/%.]+)?|divide-[\w-[\]()/%.]+|outline(?:-[\w-[\]()/%.]+)?|shadow(?:-[\w-[\]()/%.]+)?|backdrop-blur(?:-[\w-[\]()/%.]+)?|state-layer|leading-[\w-[\]()/%.]+|tracking-[\w-[\]()/%.]+|text-(?:xs|sm|base|lg|xl|[2-9]xl))$/;
const ADMIN_COLOR_OPACITY = new RegExp(`^${COLOR_PREFIX}-[\\w-]+\\/(?:\\d+%?|\\[.+\\])$`);
const ADMIN_I18N_PREFIX = "packages/admin/src/shared/i18n/";

// `packages/admin/src`에서 허용하는 정적 CSS 파일(엔트리 `@import` + 본문 문서 `.ProseMirror`/`.ma-reading` 타이포 전용).
// 일반 화면 UI의 페인팅을 새 CSS 파일로 빼서 우회하지 못하게 고정한다.
const ALLOWED_ADMIN_CSS_FILES = new Set([
	"packages/admin/src/styles.css",
	"packages/admin/src/shared/ui/prose.css",
	"packages/admin/src/shared/ui/reading.css",
	"packages/admin/src/pages/editor/ui/editor.css",
	"packages/revisions/src/admin/styles.css",
	"packages/inbox/src/admin/styles.css",
	"packages/ai/src/admin/styles.css",
	"packages/seo/src/admin/styles.css",
	"packages/mdx/src/admin/styles.css",
]);
const ADMIN_ENTRY_CSS_FILES = new Set([
	"packages/admin/src/styles.css",
	"packages/revisions/src/admin/styles.css",
	"packages/inbox/src/admin/styles.css",
	"packages/ai/src/admin/styles.css",
	"packages/seo/src/admin/styles.css",
	"packages/mdx/src/admin/styles.css",
]);

// 한글 조합 검사(`isComposing || keyCode === 229`)는 `shared/lib/keyboard.ts`의 `isComposingKey` 하나만 둔다.
// 이 검사는 사본을 잡을 뿐, 조합 검사를 빠뜨린 처리기는 잡지 못한다.
const COMPOSING_COPY = /keyCode\s*===?\s*229/;
const COMPOSING_HOME = "packages/admin/src/shared/lib/keyboard.ts";

// 음수 마진(`-ms-2`, `-mx-1.5`, `-mt-1` 등)과 음수 위치 오프셋(`-start-2`, `-top-2`, `-inset-1` 등)은 `overflow-hidden` 경계에서 잘림·삐져나옴을 일으키므로 차단한다.
const NEGATIVE_MARGIN = /^-m[trblxyse]?-(?!0(?:\.0+)?$)/;
const NEGATIVE_INSET = /^-(?:top|right|bottom|left|start|end|inset(?:-[xy])?)-(?!0(?:\.0+)?$)/;
const CSS_MARGIN_DECL =
	/(?<![\w-])(margin(?:-(?:top|right|bottom|left|inline(?:-start|-end)?|block(?:-start|-end)?))?)\s*:\s*([^;}]+)/g;
const CSS_NEGATIVE_LENGTH = /(?:^|[\s,(])-(?!0(?:\.0+)?(?![0-9.]))(?:\d|\.\d)|\b0(?:[a-z%]+)?\s+-\s+(?:\d|\.\d)/i;

// 동적 `<style>` 생성 예외: 글꼴 blob 로더와 행 맞춤 높이 시트만 허용한다.
const DYNAMIC_STYLE_TAG_EXEMPT = new Set([
	"packages/admin/src/fonts.ts",
	"packages/admin/src/pages/editor/ui/use-row-align.ts",
]);
// 화면 밖에서 바로 지우는 줄바꿈 측정용 복제 칸만 동적 속성 이름을 허용한다.
const MIRROR_MEASURE_EXEMPT = new Set(["packages/admin/src/pages/editor/ui/title-caret.ts"]);

const RAW_COLOR_VALUE =
	/(?:^|[^a-zA-Z0-9_-])(?:#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|hwb|lab|lch|color-mix)\s*\()/i;
const MONTI_VAR_ONLY = /^(?:[a-z-]+:)?var\(\s*--monti-[a-z0-9-]+\s*\)$/;

// `packages/admin/src` 인라인 `style` · `el.style`에서 `var(--monti-*)`나 `0`/`none`으로도 우회할 수 없는 직접 페인팅 속성.
const ADMIN_PAINTING_STYLE_PROPS = new Set([
	"background",
	"backgroundColor",
	"border",
	"borderTop",
	"borderRight",
	"borderBottom",
	"borderLeft",
	"borderInline",
	"borderInlineStart",
	"borderInlineEnd",
	"borderBlock",
	"borderBlockStart",
	"borderBlockEnd",
	"borderWidth",
	"borderTopWidth",
	"borderRightWidth",
	"borderBottomWidth",
	"borderLeftWidth",
	"borderStyle",
	"borderColor",
	"borderTopColor",
	"borderRightColor",
	"borderBottomColor",
	"borderLeftColor",
	"borderRadius",
	"borderTopLeftRadius",
	"borderTopRightRadius",
	"borderBottomLeftRadius",
	"borderBottomRightRadius",
	"borderStartStartRadius",
	"borderStartEndRadius",
	"borderEndStartRadius",
	"borderEndEndRadius",
	"boxShadow",
	"outline",
	"outlineColor",
	"outlineWidth",
	"outlineStyle",
	"outlineOffset",
	"backdropFilter",
	"WebkitBackdropFilter",
	"lineHeight",
	"letterSpacing",
]);

// JSX `style={{ ... }}`에서 생 리터럴을 금지할 디자인 토큰 속성.
const BLOCKED_STYLE_PROPS = new Set([
	...ADMIN_PAINTING_STYLE_PROPS,
	"color",
	"fill",
	"stroke",
	"margin",
	"marginTop",
	"marginRight",
	"marginBottom",
	"marginLeft",
	"marginInline",
	"marginInlineStart",
	"marginInlineEnd",
	"marginBlock",
	"marginBlockStart",
	"marginBlockEnd",
	"padding",
	"paddingTop",
	"paddingRight",
	"paddingBottom",
	"paddingLeft",
	"paddingInline",
	"paddingInlineStart",
	"paddingInlineEnd",
	"paddingBlock",
	"paddingBlockStart",
	"paddingBlockEnd",
	"gap",
	"rowGap",
	"columnGap",
	"fontFamily",
	"fontSize",
	"fontWeight",
	"zIndex",
]);

const ALLOWED_STYLE_KEYWORDS = new Set(["", "0", "inherit", "initial", "unset", "transparent", "currentcolor", "none"]);

const RAW_HTML_CONTROLS = new Map([
	["button", "@monti-cms/ui의 Button(또는 IconButton)"],
	["input", "@monti-cms/ui의 Input(또는 Checkbox/Switch/SearchInput)"],
	["select", "@monti-cms/ui의 Select"],
	["textarea", "@monti-cms/ui의 Textarea"],
]);

function mainCheckout(root) {
	const result = spawnSync("git", ["rev-parse", "--git-common-dir"], { cwd: root, encoding: "utf8" });
	if (result.status !== 0) return undefined;
	const common = path.resolve(root, result.stdout.trim());
	return path.basename(common) === ".git" ? path.dirname(common) : common;
}

function loadTypeScript(root) {
	const bases = [root, mainCheckout(root), path.dirname(new URL(import.meta.url).pathname)].filter(Boolean);
	for (const base of bases) {
		const req = createRequire(path.join(base, "package.json"));
		try {
			return req("typescript");
		} catch {}
	}
	throw new Error("TypeScript 모듈을 찾을 수 없습니다.");
}

function walkFiles(dir, predicate, results = []) {
	if (!existsSync(dir)) return results;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			walkFiles(full, predicate, results);
		} else if (predicate(full)) {
			results.push(full);
		}
	}
	return results;
}

/**
 * Tailwind 변형 접두사(`hover:`, `dark:`, `data-[state=open]:`, `[&>svg]:` 등)를 떼고
 * `!` 표시도 뗀 본체 유틸리티만 돌려준다. 괄호 안의 콜론(`bg-[color:var(...)]`)은 자르지 않는다.
 */
function stripVariants(token) {
	let depth = 0;
	let lastColon = -1;
	for (let i = 0; i < token.length; i++) {
		const ch = token[i];
		if (ch === "[") depth++;
		else if (ch === "]" && depth > 0) depth--;
		else if (ch === ":" && depth === 0) lastColon = i;
	}
	const base = lastColon >= 0 ? token.slice(lastColon + 1) : token;
	// `!` 표시는 앞(`!p-4`)과 뒤(`p-4!`) 어디에나 올 수 있다.
	return base.replace(/^!/, "").replace(/!$/, "");
}

function isMontiVar(value) {
	return MONTI_VAR_ONLY.test(value.trim());
}

function isAlreadyReportedElsewhere(rawToken, base) {
	for (const [pattern] of REMOVED_TOKENS) {
		pattern.lastIndex = 0;
		if (pattern.test(rawToken) || pattern.test(base)) return true;
	}
	BASE_TOKEN.lastIndex = 0;
	if (BASE_TOKEN.test(rawToken) || BASE_TOKEN.test(base)) return true;
	for (const [pattern] of VISUAL_EFFECTS) {
		pattern.lastIndex = 0;
		if (pattern.test(rawToken) || pattern.test(base)) return true;
	}
	return false;
}

/** 임의 속성 `[속성:값]`을 나눈다. 선택자(`[data-state=open]`)처럼 속성이 아닌 것은 `undefined`다. */
function arbitraryProperty(base) {
	const match = /^\[(-{0,2}[a-z][\w-]*):(.*)\]$/is.exec(base);
	if (!match) return undefined;
	const [, prop, rest] = match;
	// Tailwind는 임의 값의 `_`를 띄어쓰기로 읽는다. CSS 속성 이름은 대소문자를 가리지 않는다.
	return { prop: prop.startsWith("--") ? prop : prop.toLowerCase(), value: rest.replaceAll("_", " ").trim() };
}

/** 임의 속성은 인라인 `style`과 같은 규칙을 받는다: 페인팅 속성은 값과 상관없이, 토큰 속성은 토큰이 아닌 값이면 막는다. */
function arbitraryPropertyProblem({ prop, value }) {
	if (!prop.startsWith("--")) {
		const name = kebabToCamel(prop);
		if (ADMIN_PAINTING_STYLE_PROPS.has(name) || name === "cssText") {
			return "은 페인팅 속성이라 `packages/admin/src`에서 직접 쓰지 마세요. 시각 부품은 `@monti-cms/ui`에 구현하세요.";
		}
		if (BLOCKED_STYLE_PROPS.has(name) && !ALLOWED_STYLE_KEYWORDS.has(value.toLowerCase()) && !isMontiVar(value)) {
			return "은 디자인 토큰 우회입니다. `theme.css` 토큰 또는 표준 Tailwind 스케일을 사용하세요.";
		}
	}
	return RAW_COLOR_VALUE.test(value) ? "의 생 색상을 금지합니다. `theme.css`의 Monti 토큰을 사용하세요." : undefined;
}

/** 문자열 토큰에서 직접 페인팅 유틸리티, 색상 투명도(`/NN`), 디자인 토큰 우회 임의 값, 음수 마진을 찾는다. */
function checkClassString(text, relative, line, inClassAttr, problems) {
	for (const rawToken of text.split(/\s+/)) {
		if (!rawToken) continue;
		const base = stripVariants(rawToken);
		if (inClassAttr && NEGATIVE_MARGIN.test(base)) {
			problems.push(
				`${relative}:${line}: 음수 마진 \`${rawToken}\`을 금지합니다. \`overflow-hidden\` 경계에서 잘림을 유발하므로 부모 패딩·갭으로 정렬하세요.`,
			);
			continue;
		}
		if (inClassAttr && NEGATIVE_INSET.test(base)) {
			problems.push(
				`${relative}:${line}: 음수 위치 오프셋 \`${rawToken}\`을 금지합니다. 모서리 바깥 삐져나옴·잘림을 유발하므로 컨테이너 안쪽 좌표(\`start-*\`, \`top-*\`)나 \`@monti-cms/ui\` 부품을 사용하세요.`,
			);
			continue;
		}
		if (isAlreadyReportedElsewhere(rawToken, base)) continue;
		// 클래스를 상수에 담아 우회하지 못하게, 속성 이름을 아는 임의 속성은 className 밖의 문자열에서도 본다.
		const property = arbitraryProperty(base);
		if (property) {
			const problem = arbitraryPropertyProblem(property);
			if (problem) problems.push(`${relative}:${line}: Tailwind 임의 속성 \`${rawToken}\`${problem}`);
			continue;
		}
		if (inClassAttr && rawToken.includes("[")) {
			const match = BLOCKED_ARBITRARY_PREFIX.exec(base);
			if (match && !ADMIN_PAINTING_CLASS.test(base)) {
				const value = match[1];
				if (!isMontiVar(value)) {
					problems.push(
						`${relative}:${line}: Tailwind 임의 값 \`${rawToken}\`은 디자인 토큰 우회입니다. \`theme.css\` 토큰 또는 표준 Tailwind 스케일을 사용하세요.`,
					);
				}
				continue;
			}
		}
		if (ADMIN_COLOR_OPACITY.test(base)) {
			problems.push(
				`${relative}:${line}: 색상 투명도 유틸리티 \`${rawToken}\`을 \`packages/admin/src\`에서 직접 쓰지 마세요. 시각 부품은 \`@monti-cms/ui\`에 구현하세요.`,
			);
			continue;
		}
		if (ADMIN_PAINTING_CLASS.test(base)) {
			problems.push(
				`${relative}:${line}: 시각 유틸리티 \`${rawToken}\`을 \`packages/admin/src\`에서 직접 쓰지 마세요. 시각 부품은 \`@monti-cms/ui\`에 구현하세요.`,
			);
		}
	}
}

function isClassContext(ts, node) {
	let current = node.parent;
	while (current) {
		if (ts.isJsxAttribute(current)) {
			const name = ts.isIdentifier(current.name) ? current.name.text : "";
			return name === "className" || name.endsWith("ClassName");
		}
		if (ts.isCallExpression(current) && ts.isIdentifier(current.expression)) {
			if (CLASS_HELPER_CALLS.has(current.expression.text)) return true;
		}
		if (ts.isFunctionLike(current) || ts.isSourceFile(current)) return false;
		current = current.parent;
	}
	return false;
}

function unwrapExpression(ts, expr) {
	let cur = expr;
	while (
		ts.isParenthesizedExpression(cur) ||
		ts.isAsExpression(cur) ||
		ts.isSatisfiesExpression(cur) ||
		ts.isNonNullExpression(cur)
	) {
		cur = cur.expression;
	}
	return cur;
}

function staticStringValue(ts, expr) {
	if (!expr) return undefined;
	const inner = unwrapExpression(ts, expr);
	return ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner) ? inner.text : undefined;
}

function kebabToCamel(name) {
	return name.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
}

function isStyleObjectAccess(ts, expr) {
	const inner = unwrapExpression(ts, expr);
	return ts.isPropertyAccessExpression(inner) && inner.name.text === "style";
}

function checkStyleValueExpr(ts, propName, valueExpr, sourceFile, relative, line, problems) {
	const init = unwrapExpression(ts, valueExpr);
	if (propName === "cssText") {
		problems.push(
			`${relative}:${line}: 인라인 style \`cssText\` 대입을 금지합니다. Monti 토큰 클래스나 \`var(--monti-*)\`를 사용하세요.`,
		);
		return;
	}
	if (propName.startsWith("--")) {
		const raw = staticStringValue(ts, init);
		if (raw !== undefined && RAW_COLOR_VALUE.test(raw)) {
			problems.push(
				`${relative}:${line}: 인라인 style \`${propName}\`에 생 색상 \`"${raw.trim()}"\`을 금지합니다. \`var(--monti-*)\`를 사용하세요.`,
			);
		}
		return;
	}

	if (ADMIN_PAINTING_STYLE_PROPS.has(propName)) {
		const shown =
			ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)
				? `"${init.text.trim()}"`
				: init.getText(sourceFile);
		problems.push(
			`${relative}:${line}: 인라인 style 페인팅 속성 \`${propName}: ${shown}\`을 \`packages/admin/src\`에서 직접 쓰지 마세요. 시각 부품은 \`@monti-cms/ui\`에 구현하세요.`,
		);
		return;
	}

	if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) {
		const val = init.text.trim();
		if (ALLOWED_STYLE_KEYWORDS.has(val.toLowerCase()) || isMontiVar(val)) return;
		if (BLOCKED_STYLE_PROPS.has(propName)) {
			problems.push(
				`${relative}:${line}: 인라인 style \`${propName}: "${val}"\`을 금지합니다. Monti 토큰 클래스나 \`var(--monti-*)\`를 사용하세요.`,
			);
		} else if (RAW_COLOR_VALUE.test(val)) {
			problems.push(
				`${relative}:${line}: 인라인 style \`${propName}\`에 생 색상 \`"${val}"\`을 금지합니다. \`var(--monti-*)\`를 사용하세요.`,
			);
		}
		return;
	}

	const isNum =
		ts.isNumericLiteral(init) ||
		(ts.isPrefixUnaryExpression(init) &&
			(init.operator === ts.SyntaxKind.MinusToken || init.operator === ts.SyntaxKind.PlusToken) &&
			ts.isNumericLiteral(init.operand));
	if (isNum) {
		if (!BLOCKED_STYLE_PROPS.has(propName)) return;
		const rawNum = init.getText(sourceFile);
		if (Number(rawNum) === 0) return;
		problems.push(
			`${relative}:${line}: 인라인 style \`${propName}: ${rawNum}\`을 금지합니다. Monti 토큰 클래스나 \`var(--monti-*)\`를 사용하세요.`,
		);
		return;
	}

	if (BLOCKED_STYLE_PROPS.has(propName)) {
		problems.push(
			`${relative}:${line}: 인라인 style \`${propName}\`에 동적 값을 금지합니다. Monti 토큰 클래스나 \`--*\` CSS 변수를 사용하세요.`,
		);
	}
}

function checkInlineStyleObject(ts, obj, sourceFile, relative, problems) {
	for (const prop of obj.properties) {
		const line = sourceFile.getLineAndCharacterOfPosition(prop.getStart(sourceFile)).line + 1;
		if (!ts.isPropertyAssignment(prop)) {
			problems.push(`${relative}:${line}: 인라인 style에 전개(\`...\`)나 축약 속성을 금지합니다.`);
			continue;
		}
		const propName = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : undefined;
		if (!propName) {
			problems.push(`${relative}:${line}: 인라인 style에 계산된 속성 이름을 금지합니다.`);
			continue;
		}
		checkStyleValueExpr(ts, propName, prop.initializer, sourceFile, relative, line, problems);
	}
}

function hasFileInputType(ts, attributes) {
	for (const prop of attributes.properties) {
		if (!ts.isJsxAttribute(prop)) continue;
		if (!ts.isIdentifier(prop.name) || prop.name.text !== "type") continue;
		if (!prop.initializer) continue;
		if (ts.isStringLiteral(prop.initializer) && prop.initializer.text === "file") return true;
		if (
			ts.isJsxExpression(prop.initializer) &&
			prop.initializer.expression &&
			ts.isStringLiteral(prop.initializer.expression) &&
			prop.initializer.expression.text === "file"
		) {
			return true;
		}
	}
	return false;
}

/** 한글 조합 검사를 손으로 베낀 줄을 찾는다. */
function checkComposingCopies(relative, text, problems) {
	if (relative === COMPOSING_HOME) return;
	const lines = text.split("\n");
	for (let i = 0; i < lines.length; i++) {
		if (!COMPOSING_COPY.test(lines[i])) continue;
		problems.push(
			`${relative}:${i + 1}: 한글 조합 검사를 베끼지 마세요. \`shared/lib/keyboard.ts\`의 \`isComposingKey\`를 쓰세요.`,
		);
	}
}

function checkTsFile(ts, file, root, problems) {
	const relative = path.relative(root, file).split(path.sep).join("/");
	const text = readFileSync(file, "utf8");
	checkComposingCopies(relative, text, problems);
	const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
	const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);

	const isI18nFile = relative.startsWith(ADMIN_I18N_PREFIX);
	const visit = (node) => {
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
		if (
			ts.isStringLiteral(node) ||
			ts.isNoSubstitutionTemplateLiteral(node) ||
			ts.isTemplateHead(node) ||
			ts.isTemplateMiddle(node) ||
			ts.isTemplateTail(node)
		) {
			const isPropKey = ts.isPropertyAssignment(node.parent) && node.parent.name === node;
			const isDataAttr =
				ts.isJsxAttribute(node.parent) &&
				ts.isIdentifier(node.parent.name) &&
				node.parent.name.text.startsWith("data-");
			const inClassAttr = isClassContext(ts, node);
			if (inClassAttr || (!isI18nFile && !isPropKey && !isDataAttr)) {
				const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
				checkClassString(node.text, relative, line, inClassAttr, problems);
			}
		}

		if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && node.name.text === "style" && node.initializer) {
			const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
			if (ts.isStringLiteral(node.initializer)) {
				problems.push(
					`${relative}:${line}: 문자열 \`style\` 속성을 금지합니다. 정적 CSS 클래스나 \`var(--monti-*)\`를 사용하세요.`,
				);
			} else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
				const expr = unwrapExpression(ts, node.initializer.expression);
				if (ts.isObjectLiteralExpression(expr)) {
					checkInlineStyleObject(ts, expr, sourceFile, relative, problems);
				} else if (!(ts.isIdentifier(expr) && expr.text === "undefined")) {
					problems.push(
						`${relative}:${line}: JSX \`style\`에는 정적 객체 리터럴(\`style={{ ... }}\`)만 허용합니다. 변수·함수로 우회하지 마세요.`,
					);
				}
			}
		}

		if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
			const left = unwrapExpression(ts, node.left);
			const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
			if (ts.isPropertyAccessExpression(left) && isStyleObjectAccess(ts, left.expression)) {
				checkStyleValueExpr(ts, left.name.text, node.right, sourceFile, relative, line, problems);
			} else if (ts.isElementAccessExpression(left) && isStyleObjectAccess(ts, left.expression)) {
				const rawName = staticStringValue(ts, left.argumentExpression);
				if (rawName !== undefined) {
					const propName = rawName.startsWith("--") ? rawName : kebabToCamel(rawName);
					checkStyleValueExpr(ts, propName, node.right, sourceFile, relative, line, problems);
				} else if (!MIRROR_MEASURE_EXEMPT.has(relative)) {
					problems.push(
						`${relative}:${line}: \`style[동적 키]\` 대입을 금지합니다. 정적 CSS 클래스나 \`data-*\` 속성을 사용하세요.`,
					);
				}
			}
		}

		if (ts.isCallExpression(node)) {
			const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
			const callee = unwrapExpression(ts, node.expression);
			const calleeName = ts.isIdentifier(callee)
				? callee.text
				: ts.isPropertyAccessExpression(callee)
					? callee.name.text
					: "";
			if (calleeName === "createElement" || calleeName === "createElementNS") {
				const tagArg = staticStringValue(ts, calleeName === "createElementNS" ? node.arguments[1] : node.arguments[0]);
				if (tagArg?.toLowerCase() === "style" && !DYNAMIC_STYLE_TAG_EXEMPT.has(relative)) {
					problems.push(
						`${relative}:${line}: 동적 \`createElement("style")\` 주입을 금지합니다. 정적 CSS 파일과 \`data-*\` 속성을 사용하세요.`,
					);
				}
			}
			if (
				ts.isPropertyAccessExpression(callee) &&
				callee.name.text === "setProperty" &&
				isStyleObjectAccess(ts, callee.expression)
			) {
				const rawName = staticStringValue(ts, node.arguments[0]);
				if (rawName !== undefined) {
					const propName = rawName.startsWith("--") ? rawName : kebabToCamel(rawName);
					if (node.arguments[1]) {
						checkStyleValueExpr(ts, propName, node.arguments[1], sourceFile, relative, line, problems);
					}
				} else if (!MIRROR_MEASURE_EXEMPT.has(relative)) {
					problems.push(
						`${relative}:${line}: \`style.setProperty(동적 키, ...)\` 호출을 금지합니다. 정적 CSS 클래스나 \`data-*\` 속성을 사용하세요.`,
					);
				}
			}
			if (ts.isPropertyAccessExpression(callee) && callee.name.text === "setAttribute") {
				const attrName = staticStringValue(ts, node.arguments[0]);
				if (attrName?.toLowerCase() === "style") {
					problems.push(
						`${relative}:${line}: \`setAttribute("style", ...)\`을 금지합니다. 정적 CSS 클래스나 \`data-*\` 속성을 사용하세요.`,
					);
				}
			}
		}

		if (ts.isNewExpression(node)) {
			const callee = unwrapExpression(ts, node.expression);
			const name = ts.isIdentifier(callee)
				? callee.text
				: ts.isPropertyAccessExpression(callee)
					? callee.name.text
					: "";
			if (name === "CSSStyleSheet" && !DYNAMIC_STYLE_TAG_EXEMPT.has(relative)) {
				const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
				problems.push(`${relative}:${line}: 동적 \`CSSStyleSheet\` 생성을 금지합니다. 정적 CSS 파일을 사용하세요.`);
			}
		}

		if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
			for (const prop of node.attributes.properties) {
				if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name) && prop.name.text === "data-monti-surface") {
					const line = sourceFile.getLineAndCharacterOfPosition(prop.getStart(sourceFile)).line + 1;
					problems.push(
						`${relative}:${line}: \`data-monti-surface\`는 \`@monti-cms/ui\`의 바탕 부품(Shell · Popover · Dialog 등)에서만 선언하세요.`,
					);
				}
			}
			const tag = ts.isIdentifier(node.tagName) ? node.tagName.text : "";
			if (tag.toLowerCase() === "style") {
				const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
				problems.push(
					`${relative}:${line}: 인라인 \`<style>\` 태그를 금지합니다. 정적 CSS 파일과 \`var(--monti-*)\` 토큰을 사용하세요.`,
				);
			}
			const replacement = RAW_HTML_CONTROLS.get(tag);
			if (replacement && !(tag === "input" && hasFileInputType(ts, node.attributes))) {
				const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
				problems.push(`${relative}:${line}: 생 HTML \`<${tag}>\` 대신 ${replacement}을 사용하세요.`);
			}
		}

		ts.forEachChild(node, visit);
	};

	visit(sourceFile);
}

function checkCssFile(file, root, problems) {
	const relative = path.relative(root, file).split(path.sep).join("/");
	if (!ALLOWED_ADMIN_CSS_FILES.has(relative)) {
		problems.push(
			`${relative}:1: \`packages/admin/src\`에 새 CSS 파일을 추가하지 마세요. 시각 부품은 \`@monti-cms/ui\`에 구현하세요.`,
		);
		return;
	}
	// 주석 내용은 같은 줄 수를 유지하며 지워 줄 번호가 어긋나지 않게 한다.
	const stripped = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, " "));
	const lines = stripped.split("\n");
	if (ADMIN_ENTRY_CSS_FILES.has(relative)) {
		for (let i = 0; i < lines.length; i++) {
			const trimmed = lines[i].trim();
			if (!trimmed || trimmed.startsWith("@import ") || trimmed.startsWith("@source ")) continue;
			problems.push(
				`${relative}:${i + 1}: \`styles.css\`에는 \`@import\`와 \`@source\`만 둘 수 있습니다. 시각 부품은 \`@monti-cms/ui\`에 구현하세요.`,
			);
		}
	}
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (!RAW_COLOR_VALUE.test(line)) continue;
		problems.push(`${relative}:${i + 1}: CSS에 생 색상을 직접 쓰지 마세요. \`var(--monti-*)\` 토큰을 사용하세요.`);
	}
	for (const match of stripped.matchAll(CSS_MARGIN_DECL)) {
		const [, prop, value] = match;
		if (!CSS_NEGATIVE_LENGTH.test(value)) continue;
		const line = stripped.slice(0, match.index).split("\n").length;
		problems.push(
			`${relative}:${line}: CSS 음수 마진 \`${prop}: ${value.trim()}\`을 금지합니다. 부모 패딩·갭으로 정렬하세요.`,
		);
	}
}

/** admin · ui 파일에서 지운 토큰 이름을 찾는다. 줄 번호를 지키려고 파일 글자를 줄 단위로 훑는다. */
function checkRemovedTokens(root, problems) {
	for (const dir of REMOVED_TOKEN_DIRS) {
		for (const file of walkFiles(path.join(root, dir), (full) => REMOVED_TOKEN_FILE.test(full))) {
			const relative = path.relative(root, file).split(path.sep).join("/");
			const lines = readFileSync(file, "utf8").split("\n");
			for (let i = 0; i < lines.length; i++) {
				for (const [pattern, replacement] of REMOVED_TOKENS) {
					for (const match of lines[i].matchAll(pattern)) {
						problems.push(
							`${relative}:${i + 1}: 지운 토큰 \`${match[0]}\`은 되살리지 마세요. ${replacement}을 쓰세요.`,
						);
					}
				}
			}
		}
	}
}

/** `theme.css` 바깥의 admin · ui 파일에서 원본(Base) 토큰 직접 참조를 차단한다. */
function checkBaseTokens(root, problems) {
	for (const dir of REMOVED_TOKEN_DIRS) {
		for (const file of walkFiles(path.join(root, dir), (full) => REMOVED_TOKEN_FILE.test(full))) {
			const relative = path.relative(root, file).split(path.sep).join("/");
			if (relative === BASE_TOKEN_EXEMPT) continue;
			const lines = readFileSync(file, "utf8").split("\n");
			for (let i = 0; i < lines.length; i++) {
				for (const match of lines[i].matchAll(BASE_TOKEN)) {
					problems.push(
						`${relative}:${i + 1}: 원본(Base) 토큰 \`${match[0]}\`은 \`theme.css\` 밖에서 직접 쓰지 마세요. 쓰임새(Semantic) 또는 부품(Component) 토큰을 사용하세요.`,
					);
				}
			}
		}
	}
}

/** `theme.css` 바깥의 admin · ui 파일에서 제멋대로 만든 흐림 · 그림자와, 떠 있는 판의 z-index를 차단한다. */
function checkVisualEffects(root, problems) {
	for (const dir of REMOVED_TOKEN_DIRS) {
		for (const file of walkFiles(path.join(root, dir), (full) => REMOVED_TOKEN_FILE.test(full))) {
			const relative = path.relative(root, file).split(path.sep).join("/");
			if (relative === BASE_TOKEN_EXEMPT) continue;
			const text = readFileSync(file, "utf8");
			const floats = PORTAL_FILE.test(relative) && PORTAL_USE.test(text);
			const lines = text.split("\n");
			for (let i = 0; i < lines.length; i++) {
				for (const [pattern, what, replacement] of VISUAL_EFFECTS) {
					for (const match of lines[i].matchAll(pattern)) {
						problems.push(`${relative}:${i + 1}: ${what} \`${match[0]}\`을 직접 쓰지 마세요. ${replacement}을 쓰세요.`);
					}
				}
				for (const match of floats ? lines[i].matchAll(PORTAL_Z) : []) {
					problems.push(
						`${relative}:${i + 1}: 떠 있는 판에 \`${match[0]}\`을 주지 마세요. 나중에 열린 판이 DOM 뒤에 와서 위에 섭니다.`,
					);
				}
			}
		}
	}
}

/** `theme.css`와 담당 부품 파일 바깥에서 3층 Component(부품 전용 예외) 토큰 사용을 차단한다. */
function checkComponentTokens(root, problems) {
	for (const dir of REMOVED_TOKEN_DIRS) {
		for (const file of walkFiles(path.join(root, dir), (full) => REMOVED_TOKEN_FILE.test(full))) {
			const relative = path.relative(root, file).split(path.sep).join("/");
			const lines = readFileSync(file, "utf8").split("\n");
			for (let i = 0; i < lines.length; i++) {
				for (const [pattern, allowed, owner, replacement] of COMPONENT_TOKEN_RULES) {
					if (allowed.has(relative)) continue;
					for (const match of lines[i].matchAll(pattern)) {
						problems.push(
							`${relative}:${i + 1}: 부품(Component) 전용 토큰 \`${match[0]}\`은 ${owner} 토큰입니다. 대신 ${replacement}을 쓰세요.`,
						);
					}
				}
			}
		}
	}
}

/** `packages/admin/src`와 플러그인 어드민 UI의 정적 디자인 린트와 지운 토큰 · 원본 토큰 · 부품 전용 토큰 · 흐림 · 그림자 검사를 실행해 위반 목록을 돌려준다. */
export function checkDesignLint(root) {
	const problems = [];
	checkRemovedTokens(root, problems);
	checkBaseTokens(root, problems);
	checkComponentTokens(root, problems);
	checkVisualEffects(root, problems);

	let ts;
	for (const relDir of ADMIN_SRC_DIRS) {
		const dir = path.join(root, relDir);
		if (!existsSync(dir)) continue;

		const tsFiles = walkFiles(dir, (full) => {
			const rel = path.relative(dir, full).split(path.sep).join("/");
			return TS_FILE.test(rel) && !IGNORED_PATH.test(rel);
		});
		if (tsFiles.length > 0) {
			ts ??= loadTypeScript(root);
			for (const file of tsFiles) checkTsFile(ts, file, root, problems);
		}

		const cssFiles = walkFiles(dir, (full) => full.endsWith(".css"));
		for (const file of cssFiles) checkCssFile(file, root, problems);
	}

	return problems;
}
