// 공개 출구: 코드 블록의 모양과 검증, 표기 왕복, 하이라이터, 코드 연결 해석. React도 DOM도 쓰지 않는다.
export { ensureAnchor, nextAnchorId, removeAnchor } from "./anchors";
export { codeHighlighter, colorsOf, knownLanguage, languageName, loadLanguage } from "./highlight";
export { brokenCodeRefs, codeBlocksByRef, codeLineId, resolveCodeRef } from "./links";
export { moveLineEffects, moveLineRules } from "./move";
export { commentSyntax } from "./notation/comment-syntax";
export { contentOf } from "./notation/content";
export { readMeta, writeMeta } from "./notation/meta";
export { readFence } from "./notation/read-fence";
export { resolveCodeBlock } from "./notation/resolve";
export { writeFence } from "./notation/write-fence";
export { codeProblems } from "./problems";
export { ruleRanges, ruleRegex } from "./rules";
export { CORE_LINE_EFFECTS, codeBlockSettings, DEFAULT_CODE_LANGUAGES, DEFAULT_CODE_THEMES } from "./settings";
export { type CodeBlockAttrs, CodeBlockAttrsShape, codeOf, fontStyleCss, lineStarts } from "./shape";
export type {
	CodeBlockConfig,
	CodeBlockSettings,
	CodeColors,
	CodeFence,
	CodeLineEffectDefinition,
	CodeRange,
	CodeRefBlock,
	CodeRefOptions,
	CodeRefTarget,
	CodeRule,
	CodeThemes,
	CodeToken,
	CodeTools,
	CommentSyntax,
	Inline,
	LineEffect,
	Mark,
	ResolvedCodeBlock,
	ResolvedCodeRef,
	TextEffectRange,
} from "./types";
export {
	ANCHOR,
	CODE_TEXT_EFFECTS,
	COLLAPSE,
	type CodeTextEffect,
	MAX_HIGHLIGHT_CHARS,
	MAX_HIGHLIGHT_LINE_CHARS,
	MAX_RULE_CODE_CHARS,
	MAX_RULE_MATCHES,
	MAX_RULE_PATTERN_CHARS,
} from "./values";
