import type { AdminPluginPopupProps } from "@monti-cms/admin";
import { AiChatPanel, Skeleton } from "@monti-cms/ui";
import { useState } from "react";
import { useAi } from "./ai-context.tsx";
import { ChatMessages } from "./answer.tsx";
import { Composer } from "./composer.tsx";
import { ConversationHistory } from "./conversation-history.tsx";
import { LoadError } from "./load-error.tsx";
import { useThread } from "./use-thread.ts";

/** `에이전트` 페이지의 주소. */
const AGENT_HASH = "#/p/ai/agent";

/** 상태 줄 `Monti` 단추가 여는 창. 창 전체를 `AiChatPanel` 하나가 그린다. */
export function MontiPopup({ onClose }: Pick<AdminPluginPopupProps, "onClose">) {
	const { store, m } = useAi();
	const { status, empty, title, anchorId, thinking } = useThread();
	const [historyOpen, setHistoryOpen] = useState(false);
	const startNew = () => {
		store.startNew();
		setHistoryOpen(false);
	};
	const expand = () => {
		window.location.hash = AGENT_HASH;
		onClose();
	};
	let view = historyOpen ? <ConversationHistory onPick={() => setHistoryOpen(false)} /> : undefined;
	if (!historyOpen && status === "error") {
		view = <LoadError title={m.threadError} onRetry={() => void store.reopen()} />;
	} else if (!historyOpen && status === "loading") {
		view = (
			<div role="status" aria-label={m.loading}>
				<Skeleton corner="control" height="control" motion="delayed" />
			</div>
		);
	}
	return (
		<AiChatPanel
			title={historyOpen ? m.history : title}
			onHistory={() => setHistoryOpen((open) => !open)}
			historyOpen={historyOpen}
			historyLabel={m.history}
			onNewChat={startNew}
			newChatLabel={m.newChat}
			onExpand={expand}
			expandLabel={m.expand}
			onClose={onClose}
			closeLabel={m.close}
			view={view}
			empty={empty}
			emptyTitle={m.greeting}
			emptyDescription={null}
			thinking={thinking}
			thinkingLabel={m.thinking}
			anchorId={anchorId}
			threadLabel={m.thread}
			latestLabel={m.latest}
			footer={historyOpen ? undefined : <Composer />}
		>
			<ChatMessages />
		</AiChatPanel>
	);
}
