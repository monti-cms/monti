import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { type InboxDetail, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { createItemSession, type ItemSession } from "./item-session.ts";
import { useDraftTray } from "./use-draft-tray.ts";

const nothing = () => () => {};

/** 슬래시 메뉴나 이탈·삭제 확인 창이 열려 있으면 자동 저장을 미룬다. */
const canAutosaveNow = () =>
	document.querySelector('[data-slot="anchored"] [role="listbox"], [role="alertdialog"]') === null;

/** 처음 읽은 조각으로 편집을 시작한다. 그 뒤에 목록과 함께 다시 읽은 값은 고치던 것을 덮지 않는다. */
export function useItemSession(item: InboxDetail | undefined) {
	const { api } = useInboxUi();
	const { refresh } = useDraftTray();
	const [session, setSession] = useState<ItemSession>();
	const [revision, setRevision] = useState(0);
	const make = useCallback(
		(fresh: InboxDetail) =>
			createItemSession(
				fresh,
				async (change) => {
					const updated = await updateItem(api, change);
					refresh(updated);
					void api.invalidate("inbox");
					return updated;
				},
				{ canAutosave: canAutosaveNow },
			),
		[api, refresh],
	);
	if (item && !session) setSession(make(item));
	// 라우터 이탈 등으로 모달이 언마운트될 때 줄에 서 있던 자동 저장이 뒤늦게 나가지 않게 버린다.
	useEffect(() => () => session?.discard(), [session]);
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
