import type { CodeLineTone } from "@monti-cms/ui";
import type { CodeToken } from "../../code/types";

// Shiki 테마의 색은 제 바탕에 맞춘 것이라 관리자 화면의 줄 바탕에서는 흐릴 수 있다. 읽히는 만큼만 진하게(어두운 화면은 밝게) 옮긴다.

/** 한 바탕의 두 테마 색. */
type Surface = Record<"light" | "dark", string>;

/** `theme.css`의 `block` · `fill` · `danger-soft` · `fill-hover`가 화면에 그려지는 색. */
const BLOCK: Surface = { light: "#ffffff", dark: "#1e1e29" };
const FILL: Surface = { light: "#f3f2ee", dark: "#2a2a38" };
const DANGER: Surface = { light: "#fdecea", dark: "#432b2f" };
const PICKED: Surface = { light: "#e7e4df", dark: "#363647" };

const SURFACES: Partial<Record<CodeLineTone, Surface>> = {
	neutral: FILL,
	plus: FILL,
	warning: FILL,
	minus: DANGER,
	error: DANGER,
	picked: PICKED,
};

/** 본문 글자의 기준은 4.5다. 화면에서 색을 어림할 때 내려가지 않게 조금 더 둔다. */
const ENOUGH = 4.6;
const STEP = 0.05;

const channelsOf = (color: string) => [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));

function luminance(color: string): number {
	const [r = 0, g = 0, b = 0] = channelsOf(color).map((channel) => {
		const part = channel / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 명암비. */
function contrast(one: string, other: string): number {
	const [low = 0, high = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b);
	return (high + 0.05) / (low + 0.05);
}

/** `color`를 `end` 쪽으로 `amount`(0~1)만큼 옮긴 색. */
function mixed(color: string, end: string, amount: number): string {
	const ends = channelsOf(end);
	const parts = channelsOf(color).map((channel, at) => Math.round(channel + ((ends[at] ?? 0) - channel) * amount));
	return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

function moved(color: string, surface: string, end: string): string {
	let amount = 0;
	while (amount < 1 && contrast(mixed(color, end, amount), surface) < ENOUGH) amount += STEP;
	return amount === 0 ? color : mixed(color, end, Math.min(amount, 1));
}

/** 테마의 색은 몇 가지뿐이라 한 번 구한 것을 다시 쓴다. */
const known = new Map<string, string>();

/** `surface` 위에서 읽히는 색. `#rrggbb`가 아닌 색은 그대로 둔다. */
function readable(color: string | undefined, surface: string, end: string): string | undefined {
	if (!color || !/^#[\da-f]{6}$/i.test(color)) return color;
	const key = `${color} ${surface}`;
	const found = known.get(key) ?? moved(color, surface, end);
	known.set(key, found);
	return found;
}

/** 결이 `tone`인 줄에 놓인 색 조각을 두 테마에서 모두 읽히게 한다. */
export function readableToken(token: CodeToken, tone: CodeLineTone | undefined): CodeToken {
	const surface = (tone && SURFACES[tone]) ?? BLOCK;
	const light = readable(token.light, surface.light, "#000000");
	const dark = readable(token.dark, surface.dark, "#ffffff");
	return { ...token, ...(light ? { light } : {}), ...(dark ? { dark } : {}) };
}
