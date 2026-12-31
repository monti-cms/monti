import { type CodeTextEffect, isTextEffect } from "../values";

/** Shiki 표기의 낱말과 줄 효과. */
const SHIKI_EFFECTS: readonly [word: string, effect: string][] = [
	["++", "plus"],
	["--", "minus"],
	["highlight", "highlight"],
	["focus", "focus"],
	["warning", "warning"],
	["error", "error"],
];

const EFFECT_BY_WORD = new Map([...SHIKI_EFFECTS, ["hl", "highlight"] as const]);
const WORD_BY_EFFECT = new Map(SHIKI_EFFECTS.map(([word, effect]) => [effect, word]));

/** 글자 효과를 부르는 다른 이름. */
const ALIASES = new Map<string, CodeTextEffect>([
	["strong", "bold"],
	["em", "italic"],
	["del", "strike"],
	["u", "underline"],
	["fold", "codeFold"],
	["Tooltip", "codeTip"],
	["tooltip", "codeTip"],
]);

export const effectOfWord = (word: string): string | undefined => EFFECT_BY_WORD.get(word);
export const wordOfEffect = (effect: string): string | undefined => WORD_BY_EFFECT.get(effect);

/** 글자 효과의 제 이름. 모르는 이름이면 `undefined`다. */
export const textEffectOf = (name: string): CodeTextEffect | undefined =>
	isTextEffect(name) ? name : ALIASES.get(name);
