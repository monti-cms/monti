import type { ErrorCode } from "@monti-cms/core";
import { UiLabelsProvider } from "@monti-cms/shared-ui";
import { createContext, type ReactNode, useContext } from "react";
import { en } from "./en.ts";
import { ko, type Messages } from "./ko.ts";

export type Language = "ko" | "en";

const DICTIONARIES: Record<Language, Messages> = { ko, en };
const MessagesContext = createContext<Messages>(ko);

/** 관리자 말 한 벌을 아래에 준다(부품의 말도 함께). 말은 개인 설정의 관리자 언어다. */
export function I18nProvider({ language, children }: { language: Language; children: ReactNode }) {
	const messages = DICTIONARIES[language];
	return (
		<MessagesContext value={messages}>
			<UiLabelsProvider labels={messages.ui}>{children}</UiLabelsProvider>
		</MessagesContext>
	);
}

export const useMessages = (): Messages => useContext(MessagesContext);

/** 실패의 말: core의 `code`가 있으면 그 말, 없으면(연결 끊김 등) `unknown`. */
export function errorMessage(messages: Messages, error: unknown): string {
	const code = (error as { code?: unknown } | null)?.code;
	return typeof code === "string" && Object.hasOwn(messages.errors, code)
		? messages.errors[code as ErrorCode]
		: messages.errors.unknown;
}
