import { createContext, type ReactNode, type RefObject, useContext } from "react";
import type { AdminPluginApi } from "../model/types.ts";

// `api.openStatusBar`가 부를 상태 줄 열기 함수. `StatusBarProvider`가 자기 처리기를 꽂아 둔다.

type OpenStatusBar = AdminPluginApi["openStatusBar"];

const StatusBarOpenerContext = createContext<RefObject<OpenStatusBar | null> | null>(null);

export const noopOpenStatusBar: OpenStatusBar = () => {};

export function StatusBarOpenerProvider({
	opener,
	children,
}: {
	opener: RefObject<OpenStatusBar | null>;
	children: ReactNode;
}) {
	return <StatusBarOpenerContext value={opener}>{children}</StatusBarOpenerContext>;
}

/** 상태 줄 열기 처리기를 읽는 자리. 공급자 밖이면 `null`이다. */
export function useStatusBarOpener(): RefObject<OpenStatusBar | null> | null {
	return useContext(StatusBarOpenerContext);
}
