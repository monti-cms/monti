import { isThinking } from "../model/thread.ts";
import { conversationTitle } from "../model/title.ts";
import { useAi, useChatState } from "./ai-context.tsx";

/** 열린 대화를 그리는 데 필요한 것. 팝업과 페이지가 같은 규칙으로 보인다. */
export function useThread() {
	const { store, api } = useAi();
	const { activeId, thread, run, list } = useChatState(store);
	const empty = thread.status === "ready" && thread.messages.length === 0;
	return {
		status: thread.status,
		/** 아직 나눈 말이 없는 대화. */
		empty,
		title: conversationTitle(
			list.items.find((item) => item.id === activeId),
			thread.messages,
			api.language,
		),
		/** 지금 차례를 연 내 글. 답이 흘러드는 동안 이 글이 화면에 머문다. */
		anchorId: thread.messages.findLast((message) => message.role === "user")?.id,
		thinking: run === "streaming" && isThinking(thread.messages),
	};
}
