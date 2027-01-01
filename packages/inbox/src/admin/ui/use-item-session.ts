import { useEffect, useState, useSyncExternalStore } from "react";
import { type InboxDetail, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { createItemSession, type ItemSession } from "./item-session.ts";

const nothing = () => () => {};

/** 처음 읽은 조각으로 편집을 시작한다. 그 뒤에 목록과 함께 다시 읽은 값은 고치던 것을 덮지 않는다. */
export function useItemSession(item: InboxDetail | undefined) {
	const { api } = useInboxUi();
	const [session, setSession] = useState<ItemSession>();
	if (item && !session) {
		setSession(
			createItemSession(item, async (change) => {
				const updated = await updateItem(api, change);
				void api.invalidate("inbox");
				return updated;
			}),
		);
	}
	useEffect(() => () => session?.stop(), [session]);
	const state = useSyncExternalStore(session?.subscribe ?? nothing, () => session?.getState());
	return { session, state };
}
