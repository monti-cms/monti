import type { AdminEntryCreatedEvent, AdminPluginApi, AdminPluginContext } from "@monti-cms/admin";
import { useSyncExternalStore } from "react";
import { NEW_ENTRY } from "../model/context.ts";
import {
	type EntryRef,
	isLinkedTo,
	isUsedIn,
	linksWith,
	type PendingLink,
	withoutPending,
	withPending,
} from "../model/references.ts";
import { codeOf, type InboxDetail, type InboxListItem, inboxOf, updateItem } from "./client.ts";

// 아직 저장하지 않은 새 글에 이은 자료. 글이 만들어지면(`onEntryCreated`) 조각마다 그 글로의 연결을 서버에 적는다.

/** 다른 곳에서 먼저 고쳤으면 새로 읽어 다시 적어 보는 횟수. */
const MAX_TRIES = 3;

/** 새 글 하나의 자료. */
interface PendingRecord {
	/** 첫 저장으로 생긴 글. 아직 저장하지 않았으면 없다. */
	entry?: EntryRef;
	/** 서버에 아직 적지 못한 연결들. */
	links: readonly PendingLink<InboxListItem>[];
	syncing: boolean;
	/** 마지막으로 적어 본 것 가운데 적지 못한 것이 있다. */
	failed: boolean;
}

const NOTHING: PendingRecord = { links: [], syncing: false, failed: false };

/** 연결 하나를 서버에 적는다. 조각의 지금 값을 읽어 다른 글의 연결과 그사이 켠 사용 표시를 지킨다. */
async function attach(api: AdminPluginApi, entry: EntryRef, { item: { id }, used_at }: PendingLink<InboxListItem>) {
	for (let tried = 1; ; tried += 1) {
		try {
			const { entries, updated_at } = await inboxOf(api).get({ id });
			const was = isUsedIn(entries, entry);
			const used = was || used_at !== null;
			if (isLinkedTo(entries, entry) && was === used) return;
			await updateItem(api, { id, entries: linksWith(entries, entry, { used }), expected_updated_at: updated_at });
			return;
		} catch (error) {
			const code = codeOf(error);
			// 그사이 지운 조각은 이을 것이 없다.
			if (code === "NOT_FOUND") return;
			if (code !== "CONFLICT" || tried === MAX_TRIES) throw error;
		}
	}
}

export function createPendingReferences() {
	// 편집 화면에서 글 하나를 연 동안의 이름(`editorSessionId`)마다 하나. 이름은 다시 쓰이지 않으므로 저장하지 않고 떠난 새 글의 자료는
	// 어느 글에도 나타나지 않는다. 저장이 나가 있는 동안 떠난 글은 뒤늦게 만들어지므로 떠날 때 지우지 않는다.
	const records = new Map<string, PendingRecord>();
	const listeners = new Set<() => void>();

	const patch = (key: string, change: Partial<PendingRecord>) => {
		records.set(key, { ...(records.get(key) ?? NOTHING), ...change });
		for (const listener of listeners) listener();
	};
	const drop = (key: string, ids: readonly string[]) => {
		const links = withoutPending(records.get(key)?.links ?? [], ids);
		patch(key, links.length === 0 ? { links, failed: false } : { links });
	};

	/** 지금 글의 자료를 쥔 이름. 새 글로 시작하지 않은 글이면 없다. */
	const keyOf = ({ collection, entryId, editorSessionId }: AdminPluginContext): string | undefined => {
		if (entryId === NEW_ENTRY) return editorSessionId;
		for (const [key, { entry }] of records) {
			if (entry?.entry_id === entryId && entry?.collection === collection) return key;
		}
		return undefined;
	};
	const read = (context: AdminPluginContext): PendingRecord => records.get(keyOf(context) ?? "") ?? NOTHING;

	/** 서버에 있는 지금 글. 아직 저장하지 않은 새 글이면 `undefined`다. 화면의 맥락이 늦게 바뀌어도 만들어진 글을 안다. */
	const entryOf = (context: AdminPluginContext): EntryRef | undefined => {
		const { collection = "", entryId = "" } = context;
		return entryId === NEW_ENTRY ? read(context).entry : { collection, entry_id: entryId };
	};

	/** 남은 연결을 차례로 서버에 적는다. 적지 못한 것은 남긴다. */
	const sync = async (api: AdminPluginApi, key: string) => {
		const { entry, links, syncing } = records.get(key) ?? NOTHING;
		if (!entry || syncing || links.length === 0) return;
		patch(key, { syncing: true });
		const done: string[] = [];
		for (const link of links) {
			await attach(api, entry, link).then(
				() => done.push(link.item.id),
				() => undefined,
			);
		}
		// 서버의 목록에 나타난 뒤에 빼, 줄이 사라졌다 돌아오지 않게 한다.
		await api.invalidate("inbox").catch(() => undefined);
		patch(key, { syncing: false, failed: done.length < links.length });
		drop(key, done);
	};

	return {
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		read,
		entryOf,
		/** 새 글이 첫 저장으로 글이 되어도 이어지는 지금 글의 이름. 패널이 읽던 자리를 지키는 데 쓴다. */
		nameOf: (context: AdminPluginContext) => keyOf(context) ?? `${context.collection}:${context.entryId}`,
		/** 조각과 지금 글의 연결을 바꾼다(`null`이면 푼다). 아직 저장하지 않은 새 글이면 서버에 적지 않고 담아 둔다. */
		change: async (
			api: AdminPluginApi,
			context: AdminPluginContext,
			item: InboxListItem,
			change: { used?: boolean } | null,
			latest?: InboxDetail,
		): Promise<void> => {
			const key = keyOf(context);
			const entry = entryOf(context);
			if (!entry) {
				if (key === undefined) throw new Error("편집 화면의 이름(`editorSessionId`)이 없다");
				if (change === null) return drop(key, [item.id]);
				const used_at = change.used ? new Date().toISOString() : null;
				return patch(key, { links: withPending(read(context).links, item, used_at) });
			}
			const waiting = read(context).links.some((link) => link.item.id === item.id);
			// 적지 못하고 남은 조각은 담을 때의 값이라 낡았을 수 있다.
			const { entries, updated_at } = latest ?? (waiting ? await inboxOf(api).get({ id: item.id }) : item);
			await updateItem(api, {
				id: item.id,
				entries: linksWith(entries, entry, change),
				expected_updated_at: updated_at,
			});
			if (!waiting || key === undefined) return;
			await api.invalidate("inbox");
			drop(key, [item.id]);
		},
		/** 새 글이 글이 되었다. 담아 둔 연결을 그 글에 적는다. */
		created: (api: AdminPluginApi, { collection, entryId, editorSessionId }: AdminEntryCreatedEvent) => {
			patch(editorSessionId, { entry: { collection, entry_id: entryId } });
			return sync(api, editorSessionId);
		},
		/** 적지 못한 연결만 다시 적는다. */
		retry: (api: AdminPluginApi, context: AdminPluginContext) => sync(api, keyOf(context) ?? ""),
	};
}

export type PendingReferences = ReturnType<typeof createPendingReferences>;

export const usePendingRecord = ({ subscribe, read }: PendingReferences, context: AdminPluginContext): PendingRecord =>
	useSyncExternalStore(subscribe, () => read(context));
