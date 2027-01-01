import type { AdminPluginApi } from "@monti-cms/admin";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { type InboxMessages, MESSAGES } from "../messages.ts";

// 인박스 화면 아래로 플러그인 API와 말, 파일을 모을 폴더를 내려 준다.

export interface InboxUi {
	api: AdminPluginApi;
	m: InboxMessages;
	/** 인박스에서 올린 파일을 둘 최상위 미디어 폴더의 이름. */
	mediaFolder: string;
}

const InboxContext = createContext<InboxUi | null>(null);

export function InboxProvider({
	api,
	mediaFolder,
	children,
}: {
	api: AdminPluginApi;
	mediaFolder: string;
	children: ReactNode;
}) {
	const value = useMemo(() => ({ api, mediaFolder, m: MESSAGES[api.language] }), [api, mediaFolder]);
	return <InboxContext value={value}>{children}</InboxContext>;
}

export function useInboxUi(): InboxUi {
	const value = useContext(InboxContext);
	if (value === null) throw new Error("InboxProvider 안에서만 쓸 수 있다");
	return value;
}
