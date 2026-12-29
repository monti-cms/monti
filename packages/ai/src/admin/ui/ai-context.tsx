import type { AdminPluginApi } from "@monti-cms/admin";
import { createContext, type ReactNode, useContext, useSyncExternalStore } from "react";
import type { AiClient } from "../../client/types.ts";
import { type AiMessages, MESSAGES } from "../messages.ts";
import type { SettingsSaver } from "../store/settings-saver.ts";
import type { ChatState, ChatStore } from "../store/types.ts";

/** 플러그인 인스턴스 하나가 가진 것. 팝업 · 페이지 · 설정 탭 · 배지가 함께 쓴다. */
export interface AiInstance {
	/** 인스턴스마다 다른 값. 서버가 다른 두 인스턴스의 쿼리 캐시가 섞이지 않게 쿼리 키에 넣는다. */
	id: string;
	client: AiClient;
	store: ChatStore;
	settingsSaver: SettingsSaver;
}

const AiContext = createContext<{ instance: AiInstance; api: AdminPluginApi } | null>(null);

export function AiProvider({
	instance,
	api,
	children,
}: {
	instance: AiInstance;
	api: AdminPluginApi;
	children: ReactNode;
}) {
	return <AiContext value={{ instance, api }}>{children}</AiContext>;
}

/** 이 화면을 연 플러그인 인스턴스와, 호스트가 건넨 API · 표시 언어의 말. */
export function useAi(): AiInstance & { api: AdminPluginApi; m: AiMessages } {
	const context = useContext(AiContext);
	if (context === null) throw new Error("AiProvider 안에서만 쓸 수 있다");
	return { ...context.instance, api: context.api, m: MESSAGES[context.api.language] };
}

/** 대화 상태. 바뀔 때마다 다시 그린다. */
export function useChatState(store: ChatStore): ChatState {
	return useSyncExternalStore(store.subscribe, store.getState);
}
