import { createContext, type ReactNode, useContext } from "react";
import { en } from "./i18n/en.ts";
import { ko, type UiMessages } from "./i18n/ko.ts";

/** 공용 UI 부품의 기본 문구. 화면의 말은 호스트가 공급하고 독립 부품은 기존 한국어를 쓴다. */
const UiMessagesContext = createContext<UiMessages>(ko);
const dictionaries = { ko, en };

export function UiLanguageProvider({ language, children }: { language: "ko" | "en"; children: ReactNode }) {
	return <UiMessagesContext value={dictionaries[language]}>{children}</UiMessagesContext>;
}

export function useUiMessages(): UiMessages {
	return useContext(UiMessagesContext);
}
