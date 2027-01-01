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
	const [failed, setFailed] = useState<{ id: string; conflict: boolean }>();
	const [askingId, setAskingId] = useState<string>();
	const running = useRef(false);
	const pinning = useRef(new Set<string>());

	const fail = (failure: unknown) => {
		// 앞선 저장이 실패한 까닭은 편집(`failure`)이 이미 알린다.
		if (session?.getState().failure !== undefined) return;
		setFailed({ id, conflict: codeOf(failure) === "CONFLICT" });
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
		error: failed?.id === id ? (failed.conflict ? m.conflict : m.actionError) : undefined,
		/** 다른 곳에서 먼저 고쳐 거절됐는지. 새로 불러와야 다시 할 수 있다. */
		conflicted: failed?.id === id && failed.conflict,
		clearError: () => setFailed(undefined),
		asking: askingId === id,
		setAsking: (asking: boolean) => setAskingId(asking ? id : undefined),
		toggleStatus: (status: InboxDetail["status"]) =>
			run(async () => session?.setStatus(status === "inbox" ? "archived" : "inbox"), onClosed),
		/** 고정하고 푸는 동안에도 계속 고칠 수 있게 창을 잠그지 않는다. 같은 조각만 끝날 때까지 다시 받지 않아, 넘긴 조각은 바로 고정할 수 있다. */
		togglePin: async (pinned: boolean) => {
			if (pinning.current.has(id)) return;
			pinning.current.add(id);
			setFailed(undefined);
			await session?.setPinned(!pinned).catch(fail);
			pinning.current.delete(id);
		},
		remove: () =>
			run(async () => {
				await removeItems({ id });
				void api.invalidate("inbox");
			}, onClosed),
	};
}
