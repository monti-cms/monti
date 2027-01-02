import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Collection, Entry } from "../../../data/types.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import {
	adoptEntry,
	firstSessionKey,
	followAddress,
	type SessionAddress,
	type SessionState,
} from "../model/editor-session.ts";
import { createEditorSession, type EditorSession, type SessionHandlers } from "./editor-session.ts";

/**
 * 편집기 안쪽의 `key`: 주소가 바뀌면 새 세션(새 마운트)이다.
 * 새 글이 첫 저장으로 받은 글의 주소로 옮길 때만 같은 키를 이어, 입력하던 칸과 커서가 남는다.
 */
export function useSessionKey(address: SessionAddress) {
	const [held, setHeld] = useState(() => firstSessionKey(address));
	const next = followAddress(held, address);
	// 렌더 중에 이전 값과 비교해 고치는 React의 정해진 방식이다. effect가 아니다.
	if (next !== held) setHeld(next);
	const adopt = useCallback((entry: Entry) => setHeld((was) => adoptEntry(was, entry)), []);
	return { key: next.key, adopt };
}

interface UseEditorSessionInput {
	collectionKey: string;
	collection: Collection | undefined;
	hasBody: boolean;
	/** 세션을 시작할 글 또는 조회가 갱신되어 받은 같은 작업본. */
	loadedEntry: Entry | undefined;
	detailQueryKey: QueryKey;
	autosaveDelayMs: number;
	handlers: SessionHandlers;
}

const noSubscription = () => () => undefined;

/** 처음 값이 다 모이면 세션을 한 번 만들고, 화면에 붙였다가 사라질 때 뗀다. */
export function useEditorSession({
	collectionKey,
	collection,
	hasBody,
	loadedEntry,
	detailQueryKey,
	autosaveDelayMs,
	handlers,
}: UseEditorSessionInput): { session: EditorSession | null; state: SessionState | null } {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const latestHandlers = useRef(handlers);
	useLayoutEffect(() => {
		latestHandlers.current = handlers;
	});

	const [session, setSession] = useState<EditorSession | null>(null);
	if (session === null && collection && loadedEntry) {
		setSession(
			createEditorSession({
				client,
				queryClient,
				collectionKey,
				collection,
				hasBody,
				entry: loadedEntry,
				autosaveDelayMs,
				handlers: latestHandlers,
			}),
		);
	}

	useEffect(() => {
		if (!session) return;
		session.attach();
		return () => session.detach();
	}, [session]);

	useEffect(() => {
		if (loadedEntry) session?.receive(loadedEntry, detailQueryKey);
	}, [session, loadedEntry, detailQueryKey]);

	const state = useSyncExternalStore(session?.subscribe ?? noSubscription, () => session?.getState() ?? null);
	return { session, state };
}
