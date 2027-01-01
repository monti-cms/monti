import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type InboxDetail, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { createItemSession, type ItemSession } from "./item-session.ts";
import { itemOptions } from "./queries.ts";
import { useDraftTray } from "./use-draft-tray.ts";

const nothing = () => () => {};

/** 슬래시 메뉴나 이탈·삭제 확인 창이 열려 있으면 자동 저장을 미룬다. */
const canAutosaveNow = () =>
	document.querySelector('[data-slot="anchored"] [role="listbox"], [role="alertdialog"]') === null;

/** 한 조각을 고치기 시작한 것. */
interface Editing {
	/** 시작할 때 읽은 조각. */
	opened: InboxDetail;
	session: ItemSession;
}

/**
 * `id` 조각을 처음 읽은 값으로 편집을 시작한다. 그 뒤에 목록과 함께 다시 읽은 값은 고치던 것을 덮지 않는다.
 * 다른 조각으로 바뀌면 앞의 편집을 버리므로, 돌아와도 새로 시작한다. 고칠 때마다 새 값을 `onSaved`로 알린다.
 */
export function useItemSession(
	id: string,
	item: InboxDetail | undefined,
	onSaved: ((updated: InboxDetail) => void) | undefined,
) {
	const { api } = useInboxUi();
	const client = useQueryClient();
	const saved = useRef(onSaved);
	saved.current = onSaved;
	const { refresh } = useDraftTray();
	const [editing, setEditing] = useState<Editing>();
	const [revision, setRevision] = useState(0);
	const start = useCallback(
		(fresh: InboxDetail) => {
			const session = createItemSession(
				fresh,
				async (change) => {
					const updated = await updateItem(api, change);
					refresh(updated);
					saved.current?.(updated);
					client.setQueryData(itemOptions(api, updated.id).queryKey, (old) => old && updated);
					void api.invalidate("inbox");
					return updated;
				},
				{ canAutosave: canAutosaveNow },
			);
			setEditing({ opened: fresh, session });
		},
		[api, client, refresh],
	);
	const current = editing?.opened.id === id ? editing : undefined;
	if (editing && !current) setEditing(undefined);
	else if (item && !current) start(item);
	const session = current?.session;
	// 다른 조각으로 넘기거나 라우터 이탈 등으로 모달이 언마운트될 때 줄에 서 있던 자동 저장이 뒤늦게 나가지 않게 버린다.
	useEffect(() => () => session?.discard(), [session]);
	const state = useSyncExternalStore(session?.subscribe ?? nothing, () => session?.getState());
	const reset = useCallback(
		(fresh: InboxDetail) => {
			session?.discard();
			start(fresh);
			setRevision((count) => count + 1);
		},
		[start, session],
	);
	return { opened: current?.opened, session, state, revision, reset };
}
