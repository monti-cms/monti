// styles/theme.css의 바탕 · 글자 색이 테마 머리의 규칙을 지키는지 검사한다.
// 검사하는 것: 바탕과 상태가 '흰 판 + n칸'에 놓이는지, 마우스 올림이 3 이상 바뀌는지, 흐린 글자와 진한 선의 대비.
// 뒤집힌 판(data-monti-inverse)은 반대 테마의 쓰임새 색을 그대로 쓰므로, 그 판만의 색을 따로 정하면 실패로 알린다.
// 검사하지 못하는 것: 색 있는 줄(빨강 · 상태색), 부품이 알맞은 쓰임새 이름을 고르는지.
import { readFileSync } from "node:fs";

const STEP = { light: 4, dark: 5 };
const MIN_HOVER = 3;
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
const LADDER = [
	"frame",
	"block",
	"popover",
	"selected",
	"line",
	"line-soft",
	"row-hover",
	"fill",
	"hover",
	"fill-hover",
];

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

// OKLCH → 상대 휘도(WCAG)
function luminance({ L, C, h }) {
	const a = C * Math.cos((h * Math.PI) / 180);
	const b = C * Math.sin((h * Math.PI) / 180);
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const clamp = (x) => Math.min(Math.max(x, 0), 1);
	const r = clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
	const g = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
	const bl = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
	return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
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
		return value ? oklch(value) : null;
	};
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
	for (const [name, ctx] of Object.entries(CONTEXTS)) {
		const get = resolveContext(all, ctx.selectors);
		// 고른 선택자가 theme.css에 없으면 바깥 값으로 몰래 검사하게 되므로 실패로 알린다(선택자를 고쳐 쓰거나 나눴을 때).
		if (get.missing.length > 0) {
			errors.push(`${name}: theme.css에서 선택자를 찾지 못했다 — ${get.missing.join(", ")}`);
			continue;
		}
		// 아래 비교가 기대는 값이 하나라도 풀리지 않으면 이 맥락은 더 보지 않는다(잘못된 값으로 죽지 않게).
		const unresolved = [...LADDER, "ink-soft", "line-strong"].filter((role) => !get(role));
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
		const gap = (x, y) => Math.abs(get(x).L - get(y).L) * 100;
		if (gap("hover", ctx.surface) < MIN_HOVER - 0.01)
			errors.push(`${name}: 마우스 올림이 바탕(${ctx.surface})과 ${gap("hover", ctx.surface).toFixed(1)}만 다르다`);
		if (gap("fill-hover", "fill") < MIN_HOVER - 0.01)
			errors.push(`${name}: 칸 마우스 올림이 칸과 ${gap("fill-hover", "fill").toFixed(1)}만 다르다`);
		for (const under of [ctx.surface, "fill"]) {
			const ratio = contrast(get("ink-soft"), get(under));
			if (ratio < 4.5) errors.push(`${name}: 흐린 글자가 ${under} 위에서 대비 ${ratio.toFixed(2)}다(4.5 이상)`);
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
