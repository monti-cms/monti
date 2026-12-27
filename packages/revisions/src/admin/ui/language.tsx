import type { AdminPluginApi } from "@monti-cms/admin";
import { createContext, type ReactNode, useContext } from "react";
import { MESSAGES, type RevisionMessages } from "../messages.ts";

// 이력 화면 아래로 관리자 표시 언어를 내려 준다.

type Language = AdminPluginApi["language"];

const LanguageContext = createContext<Language>("ko");

export function LanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
	return <LanguageContext value={language}>{children}</LanguageContext>;
}

export const useLanguage = (): Language => useContext(LanguageContext);

export const useMessages = (): RevisionMessages => MESSAGES[useLanguage()];

/** 이력을 기록한 시각(다시 발행해도 발행본의 발행 시각은 그대로라 이력을 가르지 못한다. `2026. 12. 27. 오후 6:00`). */
export const formatTime = (time: string, language: Language): string =>
	new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(new Date(time));
