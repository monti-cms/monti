import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { addToTray, isInTray, refreshTray, removeFromTray, toggleInTray } from "../model/tray.ts";
import type { InboxListItem } from "./client.ts";

/** 담은 조각들과 그것을 바꾸는 일. 바뀌면 구독한 화면에 알린다. */
function createDraftTray() {
	let items: readonly InboxListItem[] = [];
	const listeners = new Set<() => void>();
	const set = (next: readonly InboxListItem[]): boolean => {
		if (next === items) return false;
		items = next;
		for (const listener of listeners) listener();
		return true;
	};
	return {
		getItems: () => items,
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		/** 차례대로 담고, 자리가 없어 담지 못한 조각들을 돌려준다. */
		add: (added: readonly InboxListItem[]) => {
			set(addToTray(items, added));
			return added.filter((item) => !isInTray(items, item.id));
		},
		/** 담거나 뺀다. 자리가 없어 담지 못했으면 `false`다. */
		toggle: (item: InboxListItem) => set(toggleInTray(items, item)),
		remove: (...ids: readonly string[]) => void set(removeFromTray(items, ids)),
		refresh: (item: InboxListItem) => void set(refreshTray(items, item)),
		clear: () => void (items.length > 0 && set([])),
	};
}

// 관리자 앱 하나에 바구니 하나. 앱과 수명이 같은 `QueryClient`에 매어, 다른 화면에 다녀와도 담은 것이 남는다.
const trays = new WeakMap<QueryClient, ReturnType<typeof createDraftTray>>();

function trayOf(client: QueryClient) {
	const existing = trays.get(client);
	if (existing) return existing;
	const made = createDraftTray();
	trays.set(client, made);
	return made;
}

/** 새 글의 글감을 모으는 초안 바구니. */
export function useDraftTray() {
	const { getItems, subscribe, ...actions } = trayOf(useQueryClient());
	const items = useSyncExternalStore(subscribe, getItems);
	return { ...actions, items, has: (id: string) => isInTray(items, id) };
}
