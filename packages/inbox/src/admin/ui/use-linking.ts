import type { AdminPluginContext } from "@monti-cms/admin";
import { useRef, useState } from "react";
import { blocksForInsert } from "../model/insert.ts";
import { isUsedIn } from "../model/references.ts";
import { codeOf, type InboxListItem, inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { usePendingRecord } from "./pending-references.ts";
import { targetOf } from "./queries.ts";

/** 지금 하고 있는 일 하나: 연결 바꾸기 · 사용 표시 · 본문에 넣기. */
interface Doing {
	id: string;
	kind: "link" | "use" | "insert";
}

/** 조각과 지금 글의 연결 · 사용 표시를 바꾸고 본문에 넣는다. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
export function useLinking(context: AdminPluginContext) {
	const { api, m, pending } = useInboxUi();
	const { syncing } = usePendingRecord(pending, context);
	const [doing, setDoing] = useState<Doing>();
	const [error, setError] = useState<string>();
	const running = useRef(false);
	const target = targetOf(context);
	const { editorSessionId } = context;

	/** `work`가 던지면 `failed`나 충돌 안내를 띄우고 `false`를 돌려준다. */
	const run = async (next: Doing, failed: string, work: () => Promise<unknown>): Promise<boolean> => {
		if (running.current) return false;
		running.current = true;
		setDoing(next);
		setError(undefined);
		let ok = false;
		try {
			await work();
			ok = true;
		} catch (failure) {
			setError(codeOf(failure) === "CONFLICT" ? m.conflict : failed);
		} finally {
			// 새 수정 시각이 목록에 반영된 뒤에 단추를 풀어 바로 다시 눌러도 가짜 충돌이 나지 않게 한다.
			try {
				if (pending.entryOf(context)) await api.invalidate("inbox");
			} finally {
				running.current = false;
				setDoing(undefined);
			}
		}
		return ok;
	};

	return {
		doing,
		/** 일이 끝나거나 새 글의 자료를 서버에 적는 동안은 다른 일을 받지 않는다. */
		busy: doing !== undefined || syncing,
		error,
		target,
		isUsed: (item: InboxListItem) => isUsedIn(item.entries, target),
		setLinked: (item: InboxListItem, linked: boolean) =>
			run({ id: item.id, kind: "link" }, m.linkError, () => pending.change(api, context, item, linked ? {} : null)),
		setUsed: (item: InboxListItem, used: boolean) =>
			run({ id: item.id, kind: "use" }, m.usedError, () => pending.change(api, context, item, { used })),
		/** 본문에 넣고 쓴 것으로 표시한다. 표시에 실패해도 넣은 글은 남으므로, 넣었는지를 돌려준다. */
		insert: async (item: InboxListItem): Promise<boolean> => {
			let inserted = false;
			await run({ id: item.id, kind: "insert" }, m.detailError, async () => {
				const detail = await inboxOf(api).get({ id: item.id });
				// 읽는 사이 다른 글을 열었으면 편집기가 받지 않는다. 그때는 사용 표시도 남기지 않는다.
				inserted = api.insertBodyBlocks(blocksForInsert(detail), { editorSessionId });
				if (!inserted) return setError(m.actionError);
				const entry = pending.entryOf(context);
				if (entry && isUsedIn(detail.entries, entry)) return;
				// 넣은 뒤의 실패는 충돌이어도 무엇이 남고 무엇이 안 됐는지를 알린다.
				await pending.change(api, context, item, { used: true }, detail).catch(() => setError(m.insertedUsedError));
			});
			return inserted;
		},
	};
}

export type Linking = ReturnType<typeof useLinking>;
