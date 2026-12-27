import type { AiClientConversationSummary } from "../../client/types.ts";
import type { ChatStore, StoreCore } from "./types.ts";

export interface ConversationListActions extends Pick<ChatStore, "loadList"> {
	/** 새로 만든 대화를 목록 맨 위에 둔다. */
	add(summary: AiClientConversationSummary): void;
	/** 방금 말을 주고받은 대화를 목록 맨 위로 올린다. */
	touch(id: string): void;
	/** 서버에서 지운다. 지운 뒤에만 목록에서 빠지고, 실패하면 던진다. */
	remove(id: string): Promise<void>;
}

/** 대화 목록을 읽고 고치는 부분. */
export function createConversationList({ client, get, set }: StoreCore): ConversationListActions {
	let loading: Promise<void> | null = null;
	/** 화면에서 목록을 고친 횟수. 읽는 동안 바뀌면 그 응답은 낡은 것이라 다시 읽는다. */
	let edits = 0;

	function edit(items: readonly AiClientConversationSummary[]): void {
		edits += 1;
		set({ list: { ...get().list, items } });
	}

	async function read(): Promise<void> {
		if (get().list.status !== "ready") set({ list: { ...get().list, status: "loading" } });
		try {
			let seen: number;
			let items: readonly AiClientConversationSummary[];
			do {
				seen = edits;
				items = await client.conversations.list();
			} while (seen !== edits);
			set({ list: { status: "ready", items } });
		} catch {
			// 이미 보이던 목록은 새로 읽지 못해도 그대로 둔다.
			if (get().list.status !== "ready") set({ list: { ...get().list, status: "error" } });
		}
	}

	return {
		loadList() {
			loading ??= read().finally(() => {
				loading = null;
			});
			return loading;
		},
		add(summary) {
			edit([summary, ...get().list.items.filter((item) => item.id !== summary.id)]);
		},
		touch(id) {
			const items = get().list.items;
			const found = items.find((item) => item.id === id);
			if (found === undefined) return;
			edit([{ ...found, updatedAt: new Date().toISOString() }, ...items.filter((item) => item !== found)]);
		},
		async remove(id) {
			await client.conversations.delete({ id });
			edit(get().list.items.filter((item) => item.id !== id));
		},
	};
}
