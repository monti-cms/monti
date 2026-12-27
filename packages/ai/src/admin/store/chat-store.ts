import { generateId, type UIMessage } from "ai";
import type { AiClient } from "../../client/types.ts";
import { answerPending, type Decisions, denyPending, pendingApprovals } from "../model/approvals.ts";
import { deriveConversationTitle, textOf } from "../model/title.ts";
import { createConversationList } from "./conversations.ts";
import { streamRun } from "./stream-run.ts";
import type { ChatState, ChatStore, Invalidate, StoreCore } from "./types.ts";

const EMPTY_THREAD: Pick<ChatState, "activeId" | "thread" | "run" | "decisions" | "runError"> = {
	activeId: null,
	thread: { status: "ready", messages: [] },
	run: null,
	decisions: {},
	runError: null,
};

const INITIAL: ChatState = {
	...EMPTY_THREAD,
	list: { status: "idle", items: [] },
	draft: "",
	deletingId: null,
	deleteError: null,
};

/** 서버에 저장된 대화 끝에 방금 보낸 메시지가 있는지. 서버가 메시지 ID를 새로 붙여, 글과 사용자 메시지 수로 가린다. */
function isSaved(saved: readonly UIMessage[], before: readonly UIMessage[], text: string): boolean {
	const users = saved.filter((message) => message.role === "user");
	return users.length > before.filter((message) => message.role === "user").length && textOf(users.at(-1)) === text;
}

/** 실행 하나를 보내고 실패를 정리하는 데 필요한 것. */
interface Turn {
	conversationId: string;
	/** 보내기 전 대화. 서버가 받지 않았으면 이것으로 돌아간다. */
	before: readonly UIMessage[];
	/** 보낼 대화. */
	messages: readonly UIMessage[];
	/** 새 메시지의 글. 승인 답이면 없다. */
	text?: string;
	invalidate: Invalidate;
}

/** 플러그인 인스턴스 하나의 대화 상태. 답을 읽는 일이 화면이 아니라 여기서 돌아, 팝업을 닫거나 페이지로 옮겨도 이어진다. */
export function createChatStore(client: AiClient): ChatStore {
	let state = INITIAL;
	const listeners = new Set<() => void>();
	/** 열린 대화에서 도는 일(답 읽기 · 대화 불러오기)의 중단기. 대화를 바꾸거나 멈추면 중단되고, 그 뒤에 온 것은 모두 버린다. */
	let work = new AbortController();

	const core: StoreCore = {
		client,
		get: () => state,
		set(change) {
			state = { ...state, ...change };
			for (const listener of listeners) listener();
		},
	};
	const { set } = core;
	const list = createConversationList(core);

	function restartWork(): AbortSignal {
		work.abort();
		work = new AbortController();
		return work.signal;
	}

	async function open(id: string): Promise<void> {
		const signal = restartWork();
		set({ ...EMPTY_THREAD, activeId: id, thread: { status: "loading", messages: [] } });
		try {
			const { messages } = await client.conversations.get({ id }, { signal });
			if (!signal.aborted) set({ thread: { status: "ready", messages } });
		} catch {
			if (!signal.aborted) set({ thread: { status: "error", messages: [] } });
		}
	}

	/** 실패한 실행을 서버에 저장된 대화와 맞춘다. 이미 저장된 메시지와 승인은 다시 보내지 않게 서버의 것을 보인다. */
	async function recover(turn: Turn, accepted: boolean, error: unknown, signal: AbortSignal): Promise<void> {
		set({ run: "syncing" });
		const detail = await client.conversations.get({ id: turn.conversationId }, { signal }).catch(() => null);
		if (signal.aborted) return;
		const { text } = turn;
		const stored = accepted || text === undefined || (detail !== null && isSaved(detail.messages, turn.before, text));
		// 저장되지 않았으면 보내기 전으로 되돌리고 글을 입력칸에 돌려준다. 그 사이에 새로 쓴 글은 지우지 않는다.
		const restored = stored ? {} : { draft: state.draft === "" ? (text ?? "") : state.draft };
		const unsynced = accepted ? state.thread.messages : turn.before;
		const messages = stored ? (detail?.messages ?? unsynced) : turn.before;
		set({ ...restored, run: null, decisions: {}, runError: error, thread: { status: "ready", messages } });
	}

	async function execute(turn: Turn, signal: AbortSignal): Promise<void> {
		const { conversationId, messages, invalidate } = turn;
		const resumes = messages.at(-1)?.role === "assistant";
		const earlier = resumes ? messages.slice(0, -1) : messages;
		let accepted = false;
		set({ run: "streaming", thread: { status: "ready", messages } });
		list.touch(conversationId);
		try {
			await streamRun({
				client,
				conversationId,
				messages,
				signal,
				invalidate,
				onAccepted: () => {
					accepted = true;
				},
				onMessage: (message) => set({ thread: { status: "ready", messages: [...earlier, message] } }),
			});
			if (!signal.aborted) set({ run: null, decisions: {} });
		} catch (error) {
			if (!signal.aborted) await recover(turn, accepted, error, signal);
		}
	}

	/** 첫 메시지를 담을 대화를 만든다. 만드는 사이에 다른 대화로 옮겼거나 실패했으면 `null`이다. */
	async function create(text: string, signal: AbortSignal): Promise<string | null> {
		set({ run: "creating" });
		try {
			const created = await client.conversations.create({ title: deriveConversationTitle(text) }, { signal });
			list.add(created);
			if (signal.aborted) return null;
			set({ activeId: created.id });
			return created.id;
		} catch (error) {
			if (!signal.aborted) set({ run: null, runError: error });
			return null;
		}
	}

	async function send(typed: string, invalidate: Invalidate): Promise<void> {
		const text = typed.trim();
		const { activeId, deletingId, run, thread } = state;
		if (text === "" || run !== null || thread.status !== "ready") return;
		if (activeId !== null && activeId === deletingId) return;
		const signal = restartWork();
		set({ runError: null });
		const conversationId = activeId ?? (await create(text, signal));
		if (conversationId === null) return;
		const message: UIMessage = { id: generateId(), role: "user", parts: [{ type: "text", text }] };
		const messages = [...denyPending(thread.messages), message];
		// 대화를 만드는 동안 이어 쓴 글은 남긴다.
		set({ decisions: {}, draft: state.draft.trim() === text ? "" : state.draft });
		await execute({ conversationId, before: thread.messages, messages, text, invalidate }, signal);
	}

	async function decide(approvalId: string, approved: boolean, invalidate: Invalidate): Promise<void> {
		const { activeId, deletingId, run, thread } = state;
		const pending = pendingApprovals(thread.messages).map((part) => part.approval.id);
		if (activeId === null || activeId === deletingId || run !== null || !pending.includes(approvalId)) return;
		const decisions: Decisions = { ...state.decisions, [approvalId]: approved };
		set({ decisions, runError: null });
		if (pending.some((id) => decisions[id] === undefined)) return;
		const before = thread.messages;
		const messages = answerPending(before, decisions);
		await execute({ conversationId: activeId, before, messages, invalidate }, restartWork());
	}

	function startNew(): void {
		restartWork();
		set(EMPTY_THREAD);
	}

	async function remove(id: string): Promise<void> {
		if (state.deletingId !== null || (state.run !== null && state.activeId === id)) return;
		set({ deletingId: id, deleteError: null });
		try {
			await list.remove(id);
			if (state.activeId === id) startNew();
		} catch (error) {
			set({ deleteError: error });
		} finally {
			set({ deletingId: null });
		}
	}

	return {
		getState: core.get,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		loadList: list.loadList,
		async open(id) {
			// 이미 열린 대화를 다시 누르면 흐르던 답을 끊지 않는다.
			if (state.activeId !== id) await open(id);
		},
		async reopen() {
			if (state.activeId !== null && state.thread.status === "error") await open(state.activeId);
		},
		startNew,
		setDraft: (draft) => set({ draft }),
		send,
		decide,
		stop() {
			if (state.run !== "streaming") return;
			restartWork();
			set({ run: null, decisions: {} });
		},
		remove,
	};
}
