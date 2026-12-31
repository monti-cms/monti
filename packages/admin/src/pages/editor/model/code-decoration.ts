import type { CodeDecoration } from "../../../shared/lib/editor-code-block.ts";

// 사이트의 코드 편집기가 준 장식에서 화면에 붙여도 되는 것만 남긴다. 속성은 그대로 DOM에 적히므로 아는 것만 받는다.

const only =
	(...values: readonly string[]) =>
	(value: string): string | null =>
		values.includes(value) ? value : null;

const COLOR = /^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|[a-z]+|(?:rgb|hsl)a?\([\d\s.,%/]+\))$/i;

/** 글자색과 글꼴 모양 가운데 받는 값. */
const DECLARATIONS: Readonly<Record<string, RegExp>> = {
	"--shiki-light": COLOR,
	"--shiki-dark": COLOR,
	"font-style": /^(?:normal|italic|oblique)$/,
	"font-weight": /^(?:normal|bold|[1-9]00)$/,
	"text-decoration": /^(?:none|(?:underline|line-through)(?: (?:underline|line-through))?)$/,
};

/** 받는 선언만 남긴 `style`. 남는 것이 없으면 `null`이다. */
function safeStyle(style: string): string | null {
	const kept = style.split(";").flatMap((declaration) => {
		const [name = "", ...value] = declaration.split(":").map((part) => part.trim());
		const isSafe = Object.hasOwn(DECLARATIONS, name) && DECLARATIONS[name]?.test(value.join(":"));
		return isSafe ? [`${name}: ${value.join(":")}`] : [];
	});
	return kept.length > 0 ? kept.join("; ") : null;
}

const ATTRS: Readonly<Record<string, (value: string) => string | null>> = {
	"data-token": only(""),
	"data-effect": only("bold", "italic", "strike", "underline", "codeTip", "codeFold"),
	"data-code-hidden": only(""),
	"data-code-wavy": only("warning", "error"),
	style: safeStyle,
};

function safeAttrs(attrs: unknown): Record<string, string> {
	const kept: Record<string, string> = {};
	for (const [name, value] of Object.entries(attrs ?? {})) {
		const safe = Object.hasOwn(ATTRS, name) && typeof value === "string" ? ATTRS[name]?.(value) : null;
		if (typeof safe === "string") kept[name] = safe;
	}
	return kept;
}

/** 코드 길이 `length` 안에서 그릴 수 있는 장식들. 정수가 아닌 자리와 빈 자리, 받는 속성이 없는 것은 뺀다. */
export function safeDecorations(decorations: readonly CodeDecoration[], length: number): CodeDecoration[] {
	return decorations.flatMap(({ from, to, attrs }) => {
		if (!Number.isInteger(from) || !Number.isInteger(to)) return [];
		const range = { from: Math.max(0, from), to: Math.min(length, to) };
		const kept = safeAttrs(attrs);
		return range.from < range.to && Object.keys(kept).length > 0 ? [{ ...range, attrs: kept }] : [];
	});
}
