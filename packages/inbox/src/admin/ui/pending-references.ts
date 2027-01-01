import type {
	AdminEditorSessionEndEvent,
	AdminEntryCreatedEvent,
	AdminPluginApi,
	AdminPluginContext,
} from "@monti-cms/admin";
import { useSyncExternalStore } from "react";
import { NEW_ENTRY, REFERENCES_KEY } from "../model/context.ts";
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
	/** 그 새 글을 쓰던 편집 화면이 끝났다. */
	ended: boolean;
}

const NOTHING: PendingRecord = { links: [], syncing: false, failed: false, ended: false };

/** 더 쓸 일이 없는 기록인지: 편집 화면이 끝났고, 글이 되지 못했거나 서버에 적을 것이 남지 않았다. */
const isSpent = ({ entry, links, syncing, ended }: PendingRecord) =>
	ended && !syncing && (entry === undefined || links.length === 0);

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
	// 어느 글에도 나타나지 않는다. 연결을 다 적었어도 편집 화면이 끝날 때까지는 둔다: 첫 저장 전에 시작한 일은 맥락이 아직 `"new"`라
	// 만들어진 글을 여기서 안다. 저장이 나가 있는 동안 떠난 글은 뒤늦게 만들어지므로 떠난 것만으로는 지우지 않는다(`ended`).
	const records = new Map<string, PendingRecord>();
	const listeners = new Set<() => void>();

	const patch = (key: string, change: Partial<PendingRecord>) => {
		const next = { ...(records.get(key) ?? NOTHING), ...change };
		if (isSpent(next)) records.delete(key);
		else records.set(key, next);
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

	/** 남은 연결을 차례로 서버에 적는다. 적지 못한 것은 남기고, 남은 것이 있는지를 돌려준다. */
	const sync = async (api: AdminPluginApi, key: string): Promise<boolean> => {
		const { entry, links, syncing } = records.get(key) ?? NOTHING;
		if (!entry || syncing || links.length === 0) return false;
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
		const rest = withoutPending(records.get(key)?.links ?? [], done);
		patch(key, { syncing: false, links: rest, failed: rest.length > 0 });
		return rest.length > 0;
	};

	return {
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		read,
		entryOf,
		/** 새 글이 첫 저장으로 글이 되어도 이어지는 지금 글의 이름. 패널이 읽던 자리를 지키는 데 쓴다. */
		nameOf: ({ collection, entryId, editorSessionId = "" }: AdminPluginContext) =>
			entryId === NEW_ENTRY || records.has(editorSessionId) ? editorSessionId : `${collection}:${entryId}`,
		/**
		 * 조각과 지금 글의 연결을 바꾼다(`null`이면 푼다). 아직 저장하지 않은 새 글이면 서버에 적지 않고 담아 둔다.
		 * `latest`는 본문에 넣으며 읽은 조각이다.
		 */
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
			const write = ({ entries, updated_at }: Pick<InboxListItem, "entries" | "updated_at">) =>
				updateItem(api, {
					id: item.id,
					entries: linksWith(entries, entry, change),
					expected_updated_at: updated_at,
				});
			const readNow = () => inboxOf(api).get({ id: item.id });
			await write(latest ?? (waiting ? await readNow() : item)).catch(async (error) => {
				// 본문에 넣을 값을 읽은 뒤 첫 저장이 연결을 적었으면 그 값은 낡았다. 본문은 이미 들어갔으니 표시만 새로 읽어 한 번 더 적는다.
				if (!latest || codeOf(error) !== "CONFLICT") throw error;
				await write(await readNow());
			});
			if (!waiting || key === undefined) return;
			await api.invalidate("inbox");
			drop(key, [item.id]);
		},
		/** 새 글이 글이 되었다. 담아 둔 연결을 그 글에 적고, 적지 못한 것이 있으면 안내와 `다시 시도`가 선 `자료` 패널을 연다. */
		created: async (api: AdminPluginApi, { collection, entryId, editorSessionId }: AdminEntryCreatedEvent) => {
			patch(editorSessionId, { entry: { collection, entry_id: entryId } });
			const failed = await sync(api, editorSessionId);
			// 그사이 떠났으면 지금 화면은 다른 글이라 그 글의 패널을 열지 않는다.
			if (failed && !records.get(editorSessionId)?.ended) api.openStatusBar(REFERENCES_KEY);
		},
		/** 편집 화면이 끝났다. 적는 중이거나 적지 못한 연결이 있을 때만 남긴다. */
		ended: ({ editorSessionId }: AdminEditorSessionEndEvent) => {
			if (records.has(editorSessionId)) patch(editorSessionId, { ended: true });
		},
		/** 적지 못한 연결만 다시 적는다. */
		retry: (api: AdminPluginApi, context: AdminPluginContext) => sync(api, keyOf(context) ?? ""),
	};
}

export type PendingReferences = ReturnType<typeof createPendingReferences>;

export const usePendingRecord = ({ subscribe, read }: PendingReferences, context: AdminPluginContext): PendingRecord =>
	useSyncExternalStore(subscribe, () => read(context));
