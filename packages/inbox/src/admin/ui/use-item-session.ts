import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { type InboxDetail, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { createItemSession, type ItemSession } from "./item-session.ts";

const nothing = () => () => {};

/** 슬래시 메뉴가 열려 있으면 `/` 문자가 자동 저장되지 않게 기다린다. */
const isSlashClosed = () => document.querySelector('[data-slot="anchored"] [role="listbox"]') === null;

/** 처음 읽은 조각으로 편집을 시작한다. 그 뒤에 목록과 함께 다시 읽은 값은 고치던 것을 덮지 않는다. */
export function useItemSession(item: InboxDetail | undefined) {
	const { api } = useInboxUi();
	const [session, setSession] = useState<ItemSession>();
	const [revision, setRevision] = useState(0);
	const make = useCallback(
		(fresh: InboxDetail) =>
			createItemSession(
				fresh,
				async (change) => {
					const updated = await updateItem(api, change);
					void api.invalidate("inbox");
					return updated;
				},
				{ canAutosave: isSlashClosed },
			),
		[api],
	);
	if (item && !session) setSession(make(item));
	useEffect(() => () => session?.stop(), [session]);
	const state = useSyncExternalStore(session?.subscribe ?? nothing, () => session?.getState());
	const reset = useCallback(
		(fresh: InboxDetail) => {
			session?.discard();
			setSession(make(fresh));
			setRevision((count) => count + 1);
		},
		[make, session],
	);
	return { session, state, revision, reset };
}
