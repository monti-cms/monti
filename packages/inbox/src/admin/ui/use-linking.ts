import type { AdminPluginContext } from "@monti-cms/admin";
import { useRef, useState } from "react";
import { codeOf, type InboxListItem, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";

/** 조각과 지금 글의 연결을 바꾼다. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
export function useLinking({ collection = "", entryId = "" }: AdminPluginContext) {
	const { api, m } = useInboxUi();
	const [pending, setPending] = useState<string>();
	const [error, setError] = useState<string>();
	const running = useRef(false);
	const setLinked = async (item: InboxListItem, linked: boolean): Promise<boolean> => {
		if (running.current) return false;
		running.current = true;
		setPending(item.id);
		setError(undefined);
		const others = item.entries.filter((link) => link.entry_id !== entryId || link.collection !== collection);
		let ok = false;
		try {
			await updateItem(api, {
				id: item.id,
				entries: linked ? [...others, { collection, entry_id: entryId }] : others,
				expected_updated_at: item.updated_at,
			});
			ok = true;
		} catch (failure) {
			setError(codeOf(failure) === "CONFLICT" ? m.conflict : m.linkError);
		} finally {
			// 새 수정 시각이 목록에 반영된 뒤에 단추를 풀어 바로 다시 눌러도 가짜 충돌이 나지 않게 한다.
			try {
				await api.invalidate("inbox");
			} finally {
				running.current = false;
				setPending(undefined);
			}
		}
		return ok;
	};
	return { pending, error, setLinked };
}
