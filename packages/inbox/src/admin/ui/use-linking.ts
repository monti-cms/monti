import type { AdminPluginContext } from "@monti-cms/admin";
import { useRef, useState } from "react";
import { blocksForInsert } from "../model/insert.ts";
import { isUsedIn, linksWith } from "../model/references.ts";
import { codeOf, type InboxListItem, inboxOf, updateItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";

/** 지금 하고 있는 일 하나: 연결 바꾸기 · 사용 표시 · 본문에 넣기. */
interface Pending {
	id: string;
	kind: "link" | "use" | "insert";
}

type LinkSource = Pick<InboxListItem, "id" | "entries"> & { updated_at: InboxListItem["updated_at"] };

/** 조각과 지금 글의 연결 · 사용 표시를 바꾸고 본문에 넣는다. 하나가 끝날 때까지 다른 하나도 받지 않는다. */
export function useLinking({ collection = "", entryId = "" }: AdminPluginContext) {
	const { api, m } = useInboxUi();
	const [pending, setPending] = useState<Pending>();
	const [error, setError] = useState<string>();
	const running = useRef(false);
	const target = { collection, entry_id: entryId };
	const isUsed = (item: InboxListItem) => isUsedIn(item.entries, target);

	const save = ({ id, entries, updated_at }: LinkSource, change: { used?: boolean } | null) =>
		updateItem(api, { id, entries: linksWith(entries, target, change), expected_updated_at: updated_at });

	/** `work`가 던지면 `failed`나 충돌 안내를 띄우고 `false`를 돌려준다. */
	const run = async (next: Pending, failed: string, work: () => Promise<unknown>): Promise<boolean> => {
		if (running.current) return false;
		running.current = true;
		setPending(next);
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
				await api.invalidate("inbox");
			} finally {
				running.current = false;
				setPending(undefined);
			}
		}
		return ok;
	};

	return {
		pending,
		error,
		isUsed,
		setLinked: (item: InboxListItem, linked: boolean) =>
			run({ id: item.id, kind: "link" }, m.linkError, () => save(item, linked ? {} : null)),
		setUsed: (item: InboxListItem, used: boolean) =>
			run({ id: item.id, kind: "use" }, m.usedError, () => save(item, { used })),
		/** 본문에 넣고 쓴 것으로 표시한다. 표시에 실패해도 넣은 글은 남으므로, 넣었는지를 돌려준다. */
		insert: async ({ id }: InboxListItem): Promise<boolean> => {
			let inserted = false;
			await run({ id, kind: "insert" }, m.detailError, async () => {
				const detail = await inboxOf(api).get({ id });
				inserted = api.insertBodyBlocks(blocksForInsert(detail));
				if (!inserted) return setError(m.actionError);
				if (isUsedIn(detail.entries, target)) return;
				// 넣은 뒤의 실패는 충돌이어도 무엇이 남고 무엇이 안 됐는지를 알린다.
				await save(detail, { used: true }).catch(() => setError(m.insertedUsedError));
			});
			return inserted;
		},
	};
}

export type Linking = ReturnType<typeof useLinking>;
