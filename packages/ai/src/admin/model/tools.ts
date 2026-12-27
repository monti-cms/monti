import { EN_TOOL_WORDS, englishWords, KO_TOOL_WORDS, koreanWords } from "./tool-words.ts";
import type { Language, ToolWords } from "./types.ts";

export interface ToolDescription extends ToolWords {
	/** 되돌리기 어렵거나 공개된 글을 내리는 일. 승인 버튼이 빨간 글자로 선다. */
	danger: boolean;
}

const DANGER = new Set([
	"trash_move",
	"trash_delete",
	"entries_unpublish",
	"entries_removeLocale",
	"revisions_delete",
	"templates_delete",
	"keys_delete",
]);

/** 도구 이름(`entries_publish`)을 사람이 읽는 말로 바꾼다. 모르는 도구(사이트 플러그인)는 이름을 풀어 쓴다. */
export function describeToolCall(name: string, language: Language): ToolDescription {
	const known = language === "ko" ? KO_TOOL_WORDS : EN_TOOL_WORDS;
	const words = Object.hasOwn(known, name) ? known[name] : unknownWords(name, language);
	return { ...words, danger: DANGER.has(name) };
}

function unknownWords(name: string, language: Language): ToolWords {
	const label = name.replaceAll("_", " ");
	return language === "ko"
		? koreanWords(`‘${label}’ 작업`, "을", "실행")
		: englishWords(["run", "running", "ran"], `“${label}”`);
}
