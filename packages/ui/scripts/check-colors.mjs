// styles/theme.css의 바탕 · 글자 색이 테마 머리의 규칙을 지키는지 검사한다.
// 검사하는 것: 바탕과 상태가 '흰 판 + n칸'에 놓이는지, 흐린 글자 · 진한 선 · AI가 제안한 글자의 대비,
// state-layer를 덮었을 때 바탕이 3 이상 바뀌고 글자가 4.5 이상(어두운 화면의 브랜드 빨강 위 흰 글자만 3.5 이상)으로 읽히며 누름이 올림보다 2 이상 진한지.
// 뒤집힌 판(data-monti-inverse)은 반대 테마의 쓰임새 색을 그대로 쓰므로, 그 판만의 색을 따로 정하면 실패로 알린다.
// 원본 색 줄은 번호가 밝기(반올림)와 맞는지, 쓰임새 색은 원본 색 줄만 가리키는지(반투명과 state-layer의 세기는 VEILS만) 본다.
// 검사하지 못하는 것: 색 있는 줄(빨강 · 상태색), 부품이 알맞은 쓰임새 이름을 고르는지, 누르는 동안의 글자 대비
// (어두운 화면의 떠 있는 판 위 빨간 글자만 누르는 동안 4.5에 조금 못 미친다).
import { readFileSync } from "node:fs";

const STEP = { light: 4, dark: 5 };
const MIN_HOVER = 3;
const MIN_PRESS = 2;
const MIN_TEXT = 4.5;
// 어두운 화면의 브랜드 빨강만 낮다. 짙은 바탕에서 가라앉지 않게 밝힌 색 위에 흰 글자를 쓴다.
const MIN_TEXT_DARK_BRAND = 3.5;
const ROOT = ":where(:root)";
const DARK_ROOT = ':where(.dark, [data-theme="dark"])';
const INVERSE = "[data-monti-inverse]";
// 쓰임새 색 묶음: 각 테마의 값이 반대 테마 안의 뒤집힌 판에도 그대로 걸린다.
const LIGHT = `${ROOT}, ${DARK_ROOT} ${INVERSE}`;
const DARK = `${DARK_ROOT}, :where(${INVERSE})`;
const CONTEXTS = {
	light: { mode: "light", surface: "frame", selectors: [ROOT, LIGHT] },
	"light block": {
		mode: "light",
		surface: "block",
		selectors: [ROOT, LIGHT, `${ROOT} [data-monti-surface="block"], ${ROOT} [data-monti-surface="popover"]`],
	},
	"light frame": { mode: "light", surface: "frame", selectors: [ROOT, LIGHT, `${ROOT} [data-monti-surface="frame"]`] },
	dark: { mode: "dark", surface: "frame", selectors: [ROOT, LIGHT, DARK] },
	"dark block": {
		mode: "dark",
		surface: "block",
		selectors: [ROOT, LIGHT, DARK, `${DARK_ROOT} [data-monti-surface="block"]`],
	},
	"dark popover": {
		mode: "dark",
		surface: "popover",
		selectors: [ROOT, LIGHT, DARK, `${DARK_ROOT} [data-monti-surface="popover"]`],
	},
	"dark frame": {
		mode: "dark",
		surface: "frame",
		selectors: [ROOT, LIGHT, DARK, `${DARK_ROOT} [data-monti-surface="frame"]`],
	},
};
// 바탕 칸 위에 놓이는 쓰임새. 표 줄무늬는 칸이 아니라 밝기 2로 정해 제외한다.
const LADDER = ["frame", "block", "popover", "selected", "line", "line-soft", "row-hover", "fill", "fill-hover"];

// state-layer를 덮어 볼 짝: [글자색, 바탕(null이면 놓인 판), 덮는 색(null이면 글자색에서 나온 색), 올림의 세기]. 브랜드는 `state-layer-dark`라 검정이고, 입력칸은 세기가 따로다.
const LAYERED = [
	["ink", null, null],
	["ink", "fill", null],
	["ink", "fill", null, "layer-hover-field"],
	["danger", null, null],
	["on-primary", "primary", null],
	["on-brand", "brand", { L: 0, C: 0, h: 0 }],
];

// 쓰임새 색 중 원본 색 줄을 가리키지 않는 것. 아래 화면을 비춰 보이게 덮는 색과 세기뿐이다.
const VEILS = new Set([
	"--monti-scrollbar",
	"--monti-scrollbar-hover",
	"--monti-layer",
	"--monti-layer-hover",
	"--monti-layer-hover-field",
	"--monti-layer-press",
]);

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

// 선형 RGB → OKLab
function lab([r, g, b]) {
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return {
		L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	};
}

const hexLinear = (hex) => [1, 3, 5].map((i) => toLinear(Number.parseInt(hex.slice(i, i + 2), 16) / 255));

function checkRamps(all, errors) {
	for (const block of all.filter((b) => b.selector === ROOT)) {
		for (const [name, value] of Object.entries(block.decls)) {
			const number = /^--monti-[a-z]+-(\d+)$/.exec(name)?.[1];
			const L = /^#[0-9a-f]{6}$/i.test(value) ? lab(hexLinear(value)).L : oklch(value)?.L;
			if (number === undefined || L === undefined) continue;
			if (Math.round(L * 100 + 1e-9) !== Number(number))
				errors.push(`원본 색 ${name}의 번호가 밝기 ${(L * 100).toFixed(1)}와 맞지 않는다`);
		}
	}
}

function checkRoles(all, errors) {
	const roleBlocks = all.filter(
		(b) => b.selector === LIGHT || b.selector === DARK || b.selector.includes("[data-monti-surface="),
	);
	for (const block of roleBlocks) {
		for (const [name, value] of Object.entries(block.decls)) {
			if (VEILS.has(name) || /^var\(--monti-[\w-]+\)$/.test(value)) continue;
			errors.push(`쓰임새 색 ${name}이 원본 색 줄을 가리키지 않고 값(${value})을 바로 쓴다`);
		}
	}
}

function blocks(css) {
	const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
	const out = [];
	for (const match of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		const selector = match[1].split(/\s+/).join(" ").trim();
		const decls = Object.fromEntries(
			[...match[2].matchAll(/(--monti-[\w-]+)\s*:\s*([^;]+);/g)].map((d) => [d[1], d[2].trim()]),
		);
		out.push({ selector, decls });
	}
	return out;
}

function oklch(value) {
	const m = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(value);
	return m ? { L: Number(m[1]), C: Number(m[2]), h: Number(m[3]) } : null;
}

// OKLCH → 선형 RGB
function linear({ L, C, h }) {
	const a = C * Math.cos((h * Math.PI) / 180);
	const b = C * Math.sin((h * Math.PI) / 180);
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	].map((x) => Math.min(Math.max(x, 0), 1));
}

function luminance(color) {
	const [r, g, b] = linear(color);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const polar = ({ L, a, b }) => ({ L, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180) / Math.PI });

// 글자색(currentcolor)에서 덮는 색을 낸다. theme.css의 --monti-layer가 쓰는 두 꼴만 안다.
function layerColor(value, text, get) {
	if (value === "currentcolor") return text;
	const mixed = /^color-mix\(in oklab, currentcolor, var\(--monti-([\w-]+)\)\)$/.exec(value ?? "")?.[1];
	const other = mixed && get(mixed);
	if (!other) return null;
	const [x, y] = [lab(linear(text)), lab(linear(other))];
	return polar({ L: (x.L + y.L) / 2, a: (x.a + y.a) / 2, b: (x.b + y.b) / 2 });
}

// 바탕 위에 색을 덮는다. 브라우저처럼 sRGB에서 섞는다.
function cover(under, layer, alpha) {
	const [u, v] = [linear(under).map(toSrgb), linear(layer).map(toSrgb)];
	return polar(lab(u.map((c, i) => toLinear(c * (1 - alpha) + v[i] * alpha))));
}

function checkLayer(name, ctx, get, errors) {
	for (const [textRole, underRole, fixed, hoverRole = "layer-hover"] of LAYERED) {
		const [hover, press] = [hoverRole, "layer-press"].map((role) => Number.parseFloat(get.raw(role)) / 100);
		const [text, under] = [get(textRole), get(underRole ?? ctx.surface)];
		const layer = text && (fixed ?? layerColor(get.raw("layer"), text, get));
		const what = `${name}: ${underRole ?? ctx.surface} 위 ${textRole} 글자의 state-layer${hoverRole === "layer-hover" ? "" : "(입력칸)"}`;
		if (!under || !layer || !hover || !press) {
			errors.push(`${what}을 계산할 수 없다`);
			continue;
		}
		const [on, down] = [cover(under, layer, hover), cover(under, layer, press)];
		const [onGap, downGap] = [on, down].map((color) => Math.abs(color.L - under.L) * 100);
		if (onGap < MIN_HOVER) errors.push(`${what}: 올려도 바탕이 ${onGap.toFixed(1)}만 바뀐다(${MIN_HOVER} 이상)`);
		if (downGap - onGap < MIN_PRESS)
			errors.push(`${what}: 누름이 올림보다 ${(downGap - onGap).toFixed(1)}만 진하다(${MIN_PRESS} 이상)`);
		const min = underRole === "brand" && ctx.mode === "dark" ? MIN_TEXT_DARK_BRAND : MIN_TEXT;
		for (const [when, color] of [
			["그대로일 때", under],
			["올렸을 때", on],
		]) {
			const ratio = contrast(text, color);
			if (ratio < min) errors.push(`${what}: ${when} 글자 대비가 ${ratio.toFixed(2)}다(${min} 이상)`);
		}
	}
}

function contrast(x, y) {
	const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
	return (hi + 0.05) / (lo + 0.05);
}

function resolveContext(all, selectors) {
	const env = {};
	const missing = [];
	for (const selector of selectors) {
		const found = all.filter((block) => block.selector === selector);
		if (found.length === 0) missing.push(selector);
		for (const block of found) Object.assign(env, block.decls);
	}
	const get = (name, depth = 0) => {
		const value = env[`--monti-${name}`];
		const ref = value && /^var\(--monti-([\w-]+)\)$/.exec(value);
		if (ref && depth < 10) return get(ref[1], depth + 1);
		if (/^#[0-9a-f]{6}$/i.test(value ?? "")) return polar(lab(hexLinear(value)));
		return value ? oklch(value) : null;
	};
	get.raw = (name) => env[`--monti-${name}`];
	get.missing = missing;
	return get;
}

export function checkColors(css) {
	const all = blocks(css);
	const errors = [];
	for (const block of all) {
		const own = Object.keys(block.decls);
		if (block.selector.includes(INVERSE) && block.selector !== LIGHT && block.selector !== DARK && own.length > 0)
			errors.push(`뒤집힌 판이 반대 테마의 값 대신 제 색을 정했다 — ${block.selector}: ${own.join(", ")}`);
	}
	checkRamps(all, errors);
	checkRoles(all, errors);
	for (const [name, ctx] of Object.entries(CONTEXTS)) {
		const get = resolveContext(all, ctx.selectors);
		// 고른 선택자가 theme.css에 없으면 바깥 값으로 몰래 검사하게 되므로 실패로 알린다(선택자를 고쳐 쓰거나 나눴을 때).
		if (get.missing.length > 0) {
			errors.push(`${name}: theme.css에서 선택자를 찾지 못했다 — ${get.missing.join(", ")}`);
			continue;
		}
		// 아래 비교가 기대는 값이 하나라도 풀리지 않으면 이 맥락은 더 보지 않는다(잘못된 값으로 죽지 않게).
		const unresolved = [...LADDER, "ink-soft", "line-strong", "ai-text", "ai-fill", "ai-soft"].filter(
			(role) => !get(role),
		);
		if (unresolved.length > 0) {
			errors.push(`${name}: OKLCH로 풀 수 없는 값이 있다 — ${unresolved.join(", ")}`);
			continue;
		}
		const step = STEP[ctx.mode];
		const block = get("block");
		for (const role of LADDER) {
			const color = get(role);
			const steps = (Math.abs(color.L - block.L) * 100) / step;
			if (Math.abs(steps - Math.round(steps)) > 0.01) {
				errors.push(`${name}: ${role}(${color.L})가 흰 판에서 ${steps.toFixed(2)}칸이다 — 칸에 놓이지 않았다`);
			}
		}
		checkLayer(name, ctx, get, errors);
		for (const under of [ctx.surface, "fill"]) {
			const ratio = contrast(get("ink-soft"), get(under));
			if (ratio < 4.5) errors.push(`${name}: 흐린 글자가 ${under} 위에서 대비 ${ratio.toFixed(2)}다(4.5 이상)`);
		}
		// 제안한 글은 제안의 면 위에서 읽혀야 한다.
		for (const under of ["ai-fill", "ai-soft"]) {
			const ratio = contrast(get("ai-text"), get(under));
			if (ratio < 4.5) errors.push(`${name}: 제안한 글자가 ${under} 위에서 대비 ${ratio.toFixed(2)}다(4.5 이상)`);
		}
		const lineRatio = contrast(get("line-strong"), block);
		if (lineRatio < 3) errors.push(`${name}: 진한 선이 흰 판 위에서 대비 ${lineRatio.toFixed(2)}다(3 이상)`);
	}
	return errors;
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const css = readFileSync(new URL("../styles/theme.css", import.meta.url), "utf8");
	const errors = checkColors(css);
	for (const error of errors) console.error(`색 규칙: ${error}`);
	if (errors.length > 0) process.exit(1);
	console.log("색 규칙: 통과");
}
