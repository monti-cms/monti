// 색 리터럴(hex, rgb[a], hsl[a])을 읽고 파랑인지 판정한다.

interface Rgba {
	r: number;
	g: number;
	b: number;
	a: number;
}

const BLUE_MIN_HUE = 200;
const BLUE_MAX_HUE = 260;
const BLUE_MIN_SATURATION = 0.2;

function hexToRgba(hex: string): Rgba | null {
	if (!/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) return null;
	const digits = hex.length <= 5 ? [...hex.slice(1)].map((d) => d + d) : (hex.slice(1).match(/../g) ?? []);
	const [r = 0, g = 0, b = 0, a = 255] = digits.map((d) => Number.parseInt(d, 16));
	return { r, g, b, a: a / 255 };
}

function channel(part: string, scale: number): number {
	return part.endsWith("%") ? (Number.parseFloat(part) / 100) * scale : Number.parseFloat(part);
}

function alphaOf(part: string | undefined): number {
	return part === undefined ? 1 : channel(part, 1);
}

function hslToRgba(h: number, s: number, l: number, a: number): Rgba {
	const k = (n: number) => (n + h / 30) % 12;
	const chroma = s * Math.min(l, 1 - l);
	const f = (n: number) => (l - chroma * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))) * 255;
	return { r: f(0), g: f(8), b: f(4), a };
}

function functionToRgba(text: string): Rgba | null {
	const match = /^(rgba?|hsla?)\(\s*([^)]*?)\s*\)$/i.exec(text);
	if (!match) return null;
	const parts = (match[2] ?? "").split(/[\s,/]+/).filter(Boolean);
	if (parts.length < 3 || parts.length > 4 || parts.some((p) => Number.isNaN(Number.parseFloat(p)))) return null;
	const [p0 = "", p1 = "", p2 = "", p3] = parts;
	if (match[1]?.toLowerCase().startsWith("rgb")) {
		return { r: channel(p0, 255), g: channel(p1, 255), b: channel(p2, 255), a: alphaOf(p3) };
	}
	const hue = ((Number.parseFloat(p0) % 360) + 360) % 360;
	return hslToRgba(
		hue,
		channel(p1, 1) / (p1.endsWith("%") ? 1 : 100),
		channel(p2, 1) / (p2.endsWith("%") ? 1 : 100),
		alphaOf(p3),
	);
}

/** 색 리터럴을 읽는다. 색이 아니거나 `var()` 같은 참조면 null. */
function parseColor(text: string): Rgba | null {
	const value = text.trim();
	return value.startsWith("#") ? hexToRgba(value) : functionToRgba(value);
}

/** HSL의 색상(도, 0~360)과 채도(0~1). */
function hueAndSaturation({ r, g, b }: Rgba): { hue: number; saturation: number } {
	const [rn, gn, bn] = [r / 255, g / 255, b / 255] as const;
	const max = Math.max(rn, gn, bn);
	const min = Math.min(rn, gn, bn);
	const delta = max - min;
	if (delta === 0) return { hue: 0, saturation: 0 };
	const lightness = (max + min) / 2;
	const saturation = delta / (1 - Math.abs(2 * lightness - 1));
	const sector = max === rn ? ((gn - bn) / delta) % 6 : max === gn ? (bn - rn) / delta + 2 : (rn - gn) / delta + 4;
	return { hue: (sector * 60 + 360) % 360, saturation };
}

/** 색상 200~260도, 채도 20% 이상, 투명하지 않은 색을 파랑으로 본다. */
export function isBlue(text: string): boolean {
	const rgba = parseColor(text);
	if (!rgba || rgba.a <= 0) return false;
	const { hue, saturation } = hueAndSaturation(rgba);
	return hue >= BLUE_MIN_HUE && hue <= BLUE_MAX_HUE && saturation >= BLUE_MIN_SATURATION;
}
