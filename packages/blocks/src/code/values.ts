/** 코드 안의 글자에 줄 수 있는 효과. */
export const CODE_TEXT_EFFECTS = Object.freeze([
	"bold",
	"italic",
	"strike",
	"underline",
	"codeFold",
	"codeTip",
] as const);
export type CodeTextEffect = (typeof CODE_TEXT_EFFECTS)[number];

export const isTextEffect = (name: string): name is CodeTextEffect => CODE_TEXT_EFFECTS.some((each) => each === name);

/** 첫 줄만 남기고 접는 줄들. */
export const COLLAPSE = "collapse";
/** 글의 코드 연결(`codeRef`)이 가리키는 이름을 붙인 줄들. */
export const ANCHOR = "anchor";

/** 줄 효과의 이름. 사이트가 더한 효과도 이 모양이다. */
export const EFFECT_NAME = /^[a-z][a-z0-9-]*$/;

/** 규칙 하나가 찾는 곳의 최대 개수. */
export const MAX_RULE_MATCHES = 500;
/** 규칙에 적는 정규식의 최대 길이. */
export const MAX_RULE_PATTERN_CHARS = 256;
/** 규칙을 돌리는 코드의 최대 길이. */
export const MAX_RULE_CODE_CHARS = 100_000;
/** 색칠하는 코드의 최대 길이. */
export const MAX_HIGHLIGHT_CHARS = 100_000;
/** 색칠하는 한 줄의 최대 길이. 줄이 길수록 색칠하는 시간이 제곱으로 는다. */
export const MAX_HIGHLIGHT_LINE_CHARS = 1_000;
