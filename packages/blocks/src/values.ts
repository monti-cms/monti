/** `callout`의 `tone`이 가질 수 있는 값. */
export const CALLOUT_TONES = Object.freeze(["note", "tip", "info", "warning", "danger"] as const);
export type CalloutTone = (typeof CALLOUT_TONES)[number];

/** `color` 마크의 `color`와 `background`가 가질 수 있는 색 이름. */
export const COLOR_NAMES = Object.freeze([
	"gray",
	"red",
	"orange",
	"yellow",
	"green",
	"blue",
	"purple",
	"pink",
] as const);
export type ColorName = (typeof COLOR_NAMES)[number];
