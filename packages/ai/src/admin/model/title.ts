import type { UIMessage } from "ai";
import { MESSAGES } from "../messages.ts";
import type { Language } from "./types.ts";

/** 대화 제목의 최대 글자 수(말줄임표 포함). */
const MAX_LENGTH = 48;

/** 첫 메시지로 만든 대화 제목: 공백과 줄바꿈을 공백 하나로 모으고, 48자를 넘으면 줄여 `…`를 붙인다. */
export function deriveConversationTitle(text: string): string {
	const letters = Array.from(text.trim().replace(/\s+/g, " "));
	if (letters.length <= MAX_LENGTH) return letters.join("");
	return `${letters
		.slice(0, MAX_LENGTH - 1)
		.join("")
		.trimEnd()}…`;
}

/** 메시지에 든 글. */
export function textOf(message: UIMessage | undefined): string {
	return (message?.parts ?? []).flatMap((part) => (part.type === "text" ? [part.text] : [])).join("");
}

/** 화면에 보일 대화 이름: 저장된 제목, 없으면 첫 사용자 메시지로 만든 제목, 그것도 없으면 `새 대화`. */
export function conversationTitle(
	summary: { title: string } | undefined,
	messages: readonly UIMessage[],
	language: Language,
): string {
	if (summary !== undefined && summary.title.trim() !== "") return summary.title;
	const first = deriveConversationTitle(textOf(messages.find((message) => message.role === "user")));
	return first === "" ? MESSAGES[language].newChat : first;
}
