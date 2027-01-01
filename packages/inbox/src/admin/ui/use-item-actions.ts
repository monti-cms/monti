import { useRef, useState } from "react";
import { codeOf, type InboxDetail } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemSession } from "./item-session.ts";
import { useRemoveItems } from "./use-remove-items.ts";

/** 상세 창의 상단 단추들이 하는 일. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
export function useItemActions(id: string, session: ItemSession | undefined, onClosed: () => void) {
	const { api, m } = useInboxUi();
	const removeItems = useRemoveItems();
	const [busy, setBusy] = useState(false);
	// 창을 연 채 다른 조각으로 넘기면 앞 조각의 실패와 물음은 지난 일이므로, 어느 조각의 것인지 함께 쥔다.
	const [failed, setFailed] = useState<{ id: string; message: string }>();
	const [askingId, setAskingId] = useState<string>();
	const running = useRef(false);
	const pinning = useRef(false);

	const fail = (failure: unknown) => {
		// 앞선 저장이 실패한 까닭은 편집(`failure`)이 이미 알린다.
		if (session?.getState().failure !== undefined) return;
		setFailed({ id, message: codeOf(failure) === "CONFLICT" ? m.conflict : m.actionError });
	};
	const run = async (work: () => Promise<unknown>, done?: () => void) => {
		if (running.current) return;
		running.current = true;
		setBusy(true);
		setFailed(undefined);
		try {
			await work();
			done?.();
		} catch (failure) {
			setAskingId(undefined);
			fail(failure);
		} finally {
			running.current = false;
			setBusy(false);
		}
	};
	return {
		busy,
		error: failed?.id === id ? failed.message : undefined,
		asking: askingId === id,
		setAsking: (asking: boolean) => setAskingId(asking ? id : undefined),
		toggleStatus: (status: InboxDetail["status"]) =>
			run(async () => session?.setStatus(status === "inbox" ? "archived" : "inbox"), onClosed),
		/** 고정하고 푸는 동안에도 계속 고칠 수 있게 창을 잠그지 않는다. */
		togglePin: async (pinned: boolean) => {
			if (pinning.current) return;
			pinning.current = true;
			setFailed(undefined);
			await session?.setPinned(!pinned).catch(fail);
			pinning.current = false;
		},
		remove: () =>
			run(async () => {
				await removeItems({ id });
				void api.invalidate("inbox");
			}, onClosed),
	};
}
