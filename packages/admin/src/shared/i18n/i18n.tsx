import type { ErrorCode } from "@monti-cms/core";
import { UiLanguageProvider } from "@monti-cms/ui";
import { createContext, type ReactNode, useContext } from "react";
import { en } from "./en.ts";
import { ko, type Messages } from "./ko.ts";

export type Language = "ko" | "en";

const DICTIONARIES: Record<Language, Messages> = { ko, en };
const LanguageContext = createContext<Language>("ko");

/** 관리자 말 한 벌을 아래에 준다. 말은 개인 설정의 관리자 언어다. */
export function I18nProvider({ language, children }: { language: Language; children: ReactNode }) {
	return (
		<LanguageContext value={language}>
			<UiLanguageProvider language={language}>{children}</UiLanguageProvider>
		</LanguageContext>
	);
}

export const useLanguage = (): Language => useContext(LanguageContext);

export const useMessages = (): Messages => DICTIONARIES[useLanguage()];

/** 실패의 말: core의 `code`가 있으면 그 말, 없으면(연결 끊김 등) `unknown`. */
export function errorMessage(messages: Messages, error: unknown): string {
	const code = (error as { code?: unknown } | null)?.code;
	return typeof code === "string" && Object.hasOwn(messages.errors, code)
		? messages.errors[code as ErrorCode]
		: messages.errors.unknown;
}
