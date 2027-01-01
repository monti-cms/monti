import type { AdminPluginApi, AdminPluginContext } from "@monti-cms/admin";
import { expect, it, vi } from "vitest";
import { createInboxStore, stored } from "../../../dev/memory-store.ts";
import type { InboxListItem } from "./client.ts";
import { createPendingReferences } from "./pending-references.ts";

/** 조각 하나를 담은 새 글. `save`는 첫 저장의 답이 온 것이고, `hold`는 다음 `inbox.update`를 붙들어 둔다. */
async function newEntry() {
	const store = createInboxStore([stored({ id: "a", title: "담은 조각" })]);
	const update = vi.fn(async (input: Parameters<typeof store.update>[0]) => store.update(input));
	const openStatusBar = vi.fn();
	const wire = (value: unknown) => JSON.parse(JSON.stringify(value));
	const inbox = {
		get: async (input: { id: string }) => wire(store.get(input)),
		update: async (input: Parameters<typeof store.update>[0]) => wire(await update(input)),
	};
	const api = { openStatusBar, invalidate: async () => {}, resource: () => inbox } as unknown as AdminPluginApi;
	const pending = createPendingReferences();
	const fresh: AdminPluginContext = {
		screen: "editor",
		collection: "posts",
		entryId: "new",
		editorSessionId: crypto.randomUUID(),
	};
	const event = { collection: "posts", entryId: "made", editorSessionId: fresh.editorSessionId ?? "" };
	await pending.change(api, fresh, wire(store.list().items[0]) as InboxListItem, {});
	return {
		api,
		pending,
		fresh,
		update,
		openStatusBar,
		/** 나중에 다시 연 그 글. */
		reopened: { ...fresh, entryId: "made", editorSessionId: crypto.randomUUID() },
		save: () => pending.created(api, event),
		leave: () => pending.ended(event),
		links: (context: AdminPluginContext) => pending.read(context).links.length,
	};
}

const MADE = { collection: "posts", entry_id: "made" };

it("INB-ADM-52 새 글에 담아 둔 자료는 쓸 일이 끝나면 버리고, 저장이 나가 있거나 적지 못한 것은 남긴다", async () => {
	const abandoned = await newEntry();
	const kept = abandoned.links(abandoned.fresh);
	abandoned.leave();
	// INB-ADM-52.1
	expect([kept, abandoned.links(abandoned.fresh)]).toEqual([1, 0]);

	const finished = await newEntry();
	await finished.save();
	const during = finished.pending.entryOf(finished.fresh);
	finished.leave();
	// INB-ADM-52.2
	expect([during, finished.pending.entryOf(finished.fresh)]).toEqual([MADE, undefined]);

	const leaving = await newEntry();
	const saving = leaving.save();
	leaving.leave();
	const writing = leaving.links(leaving.fresh);
	await saving;
	// INB-ADM-52.3
	expect([writing, leaving.update.mock.calls.length, leaving.pending.entryOf(leaving.fresh)]).toEqual([
		1,
		1,
		undefined,
	]);

	const broken = await newEntry();
	broken.update.mockRejectedValueOnce(new Error("서버 오류"));
	const failing = broken.save();
	broken.leave();
	await failing;
	// INB-ADM-52.4
	expect([broken.links(broken.reopened), broken.openStatusBar.mock.calls]).toEqual([1, []]);
	await broken.pending.retry(broken.api, broken.reopened);
	// INB-ADM-52.5
	expect(broken.pending.entryOf(broken.fresh)).toBeUndefined();
});
