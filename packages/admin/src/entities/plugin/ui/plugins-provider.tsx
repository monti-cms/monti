import { createContext, type ReactNode, useContext } from "react";
import type { AdminPlugin } from "../plugin.ts";

// 사이트가 넘긴 플러그인 목록. 상태 줄과 편집 화면의 글쓰기 진단이 함께 읽는다.

const PluginsContext = createContext<readonly AdminPlugin[]>([]);

export function PluginsProvider({ plugins, children }: { plugins: readonly AdminPlugin[]; children: ReactNode }) {
	return <PluginsContext value={plugins}>{children}</PluginsContext>;
}

/** 등록된 플러그인들. 공급자 밖이면 없다. */
export function usePlugins(): readonly AdminPlugin[] {
	return useContext(PluginsContext);
}
