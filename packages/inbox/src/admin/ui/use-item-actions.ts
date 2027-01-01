import { useRef, useState } from "react";
import { codeOf, type InboxDetail, inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemSession } from "./item-session.ts";
import { usePromote } from "./promote.tsx";

/** 상세 창의 상단 단추들이 하는 일. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
export function useItemActions(id: string, session: ItemSession | undefined, onClosed: () => void) {
	const { api, m } = useInboxUi();
	const promotion = usePromote();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [asking, setAsking] = useState<"remove" | "promote">();
	const running = useRef(false);

	const run = async (work: () => Promise<unknown>, done?: () => void) => {
		if (running.current) return;
		running.current = true;
		setBusy(true);
		setError(undefined);
		try {
			await work();
			done?.();
		} catch (failure) {
			setAsking(undefined);
			// 앞선 저장이 실패한 까닭은 편집(`failure`)이 이미 알린다.
			if (session?.getState().failure === undefined) {
				setError(codeOf(failure) === "CONFLICT" ? m.conflict : m.actionError);
			}
		} finally {
			running.current = false;
			setBusy(false);
		}
	};
	return {
		busy,
		error,
		asking,
		setAsking,
		promotion,
		toggleStatus: (status: InboxDetail["status"]) =>
			run(async () => session?.setStatus(status === "inbox" ? "archived" : "inbox"), onClosed),
		remove: () =>
			run(async () => {
				await inboxOf(api).delete({ id });
				void api.invalidate("inbox");
			}, onClosed),
		promote: (includeBody = false) =>
			run(async () => {
				await session?.save();
				await promotion.promote([id], { includeBody });
			}),
	};
}
