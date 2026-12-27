import { createContext, type ReactNode, type RefObject, useContext, useRef } from "react";
import { AdminClientError } from "../../../shared/api/client.ts";
import type { AdminPluginApi } from "../model/types.ts";

// `api.replaceEntry`가 부를 편집기. 열린 편집 화면이 자기 처리기를 꽂고 떠날 때 뺀다. 플러그인 API는 부를 때 읽으므로 글을 옮겨도
// 같은 객체로 남는다.

type ReplaceEntry = AdminPluginApi["replaceEntry"];

const EntryReplacerContext = createContext<RefObject<ReplaceEntry | null> | null>(null);

/** 열린 편집기가 없을 때의 답. */
export const rejectReplaceEntry: ReplaceEntry = async () => {
	throw new AdminClientError("BAD_REQUEST", "저장된 글을 편집하는 동안에만 글을 바꿀 수 있다");
};

export function EntryReplacerProvider({ children }: { children: ReactNode }) {
	const current = useRef<ReplaceEntry | null>(null);
	return <EntryReplacerContext value={current}>{children}</EntryReplacerContext>;
}

/** 편집 화면이 처리기를 꽂는 자리. 공급자 밖이면 `null`이다. */
export function useEntryReplacer(): RefObject<ReplaceEntry | null> | null {
	return useContext(EntryReplacerContext);
}
