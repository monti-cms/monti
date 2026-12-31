import type { CodeLineTone } from "@monti-cms/ui";
import type { LineEffect } from "../../code/types";
import { COLLAPSE } from "../../code/values";
import type { CodeLines } from "./code-lines";

// 줄 효과가 화면의 한 줄을 어떻게 보이게 하는지.

/** 한 줄에 효과가 여럿이면 앞의 것을 보인다. */
const TONES: readonly (readonly [effect: string, tone: CodeLineTone])[] = [
	["error", "error"],
	["warning", "warning"],
	["minus", "minus"],
	["plus", "plus"],
	["focus", "focus"],
];

const hasEffect = (effects: readonly LineEffect[], name: string, line: number) =>
	effects.some((effect) => effect.name === name && effect.start <= line && line < effect.end);

/** 초점을 둔 줄이 있으면 나머지 줄은 문법 색을 빼고 흐리게 그린다. */
export const isDimmed = (effects: readonly LineEffect[], line: number): boolean =>
	effects.some(({ name }) => name === "focus") && !hasEffect(effects, "focus", line);

/** 경고와 오류가 걸린 줄의 물결 밑줄. 둘 다면 오류다. */
export const waveOf = (effects: readonly LineEffect[], line: number): "warning" | "error" | undefined =>
	(["error", "warning"] as const).find((name) => hasEffect(effects, name, line));

/** 줄 하나의 결과 표시. 사이트가 더한 효과는 강조처럼 보인다. */
export function lookOf(effects: readonly LineEffect[], line: number): { tone?: CodeLineTone; mark?: "+" | "−" } {
	const own = effects.filter(({ name, start, end }) => name !== COLLAPSE && start <= line && line < end);
	const names = own.map(({ name }) => name).filter((name) => name !== "anchor");
	const [, known] = TONES.find(([name]) => names.includes(name)) ?? [];
	const tone = known ?? (names.length > 0 ? "neutral" : isDimmed(effects, line) ? "dim" : undefined);
	const mark = names.includes("minus") ? "−" : names.includes("plus") ? "+" : undefined;
	return { ...(tone ? { tone } : {}), ...(mark ? { mark } : {}) };
}

/** 줄 하나의 바탕. 줄 번호로 고른 줄은 효과보다 고른 것을 앞세운다. */
export const groundOf = (effects: readonly LineEffect[], picked: CodeLines | null, line: number) =>
	picked && picked.start <= line && line < picked.end ? "picked" : lookOf(effects, line).tone;
