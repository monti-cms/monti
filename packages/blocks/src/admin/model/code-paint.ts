import type { CodeDecoration } from "@monti-cms/admin";
import { ruleRanges } from "../../code/rules";
import { fontStyleCss, lineStarts } from "../../code/shape";
import type { CodeRule, CodeToken, LineEffect } from "../../code/types";

// 고치는 코드 위에 덧그릴 것: 문법 색, 규칙이 찾은 글자, 경고 · 오류의 물결 밑줄, 닫은 접기가 숨긴 줄.

export interface CodePaint {
	code: string;
	/** 줄마다의 색 조각. 아직 색칠하지 못했으면 비어 있다. */
	painted: readonly (readonly CodeToken[])[] | undefined;
	effects: readonly LineEffect[];
	rules: readonly CodeRule[];
	/** 지시자만 있는 줄. 규칙이 그 안에서 찾은 것은 그리지 않는다. */
	isDirective: (line: number) => boolean;
	/** 닫은 접기들. */
	closed: readonly LineEffect[];
}

function tokenStyle({ light, dark, fontStyle }: CodeToken): string {
	const { fontStyle: slant, fontWeight } = fontStyleCss(fontStyle);
	return [
		light && `--shiki-light: ${light}`,
		dark && `--shiki-dark: ${dark}`,
		slant && `font-style: ${slant}`,
		fontWeight && `font-weight: ${fontWeight}`,
	]
		.filter(Boolean)
		.join("; ");
}

const hasEffect = (effects: readonly LineEffect[], name: string, line: number) =>
	effects.some((effect) => effect.name === name && effect.start <= line && line < effect.end);

/** 초점을 둔 줄이 있으면 나머지 줄은 문법 색을 빼고 흐리게 그린다. */
export const isDimmed = (effects: readonly LineEffect[], line: number): boolean =>
	effects.some(({ name }) => name === "focus") && !hasEffect(effects, "focus", line);

function tokenDecorations({ painted = [], effects }: CodePaint, starts: readonly number[]): CodeDecoration[] {
	return painted.flatMap((tokens, line) => {
		let at = starts[line] ?? 0;
		const dimmed = isDimmed(effects, line);
		return tokens.map((token) => {
			const from = at;
			at += token.text.length;
			const style = dimmed ? "" : tokenStyle(token);
			return { from, to: at, attrs: { "data-token": "", ...(style ? { style } : {}) } };
		});
	});
}

function ruleDecorations({ code, rules, isDirective }: CodePaint, starts: readonly number[]): CodeDecoration[] {
	return rules.flatMap((rule) =>
		ruleRanges(rule, code)
			.filter(({ from }) => !isDirective(starts.findLastIndex((start) => start <= from)))
			.map((range) => ({ ...range, attrs: { "data-effect": rule.name } })),
	);
}

/** 경고와 오류가 걸린 줄의 물결 밑줄. 둘 다면 오류다. */
export const waveOf = (effects: readonly LineEffect[], line: number): "warning" | "error" | undefined =>
	(["error", "warning"] as const).find((name) => hasEffect(effects, name, line));

/** 코드 위의 장식 전부. */
export function decorationsOf(paint: CodePaint): CodeDecoration[] {
	const { code, effects, closed } = paint;
	const starts = lineStarts(code);
	/** `line`번째 줄이 끝나는 자리. 줄바꿈은 들어가지 않는다. */
	const endOf = (line: number) => (starts[line + 1] ?? code.length + 1) - 1;
	const waves = starts.flatMap((from, line) => {
		const wave = waveOf(effects, line);
		return wave ? [{ from, to: endOf(line), attrs: { "data-code-wavy": wave } }] : [];
	});
	const hidden = closed.map(({ start, end }) => ({
		from: endOf(start),
		to: endOf(end - 1),
		attrs: { "data-code-hidden": "" },
	}));
	return [...tokenDecorations(paint, starts), ...ruleDecorations(paint, starts), ...waves, ...hidden];
}
