import { Banner, ConfirmDialog, ConversationList, ConversationListItem, Skeleton } from "@monti-cms/ui";
import { useEffect, useState } from "react";
import { formatAiError } from "../model/error.ts";
import { shortTime } from "../model/time.ts";
import { conversationTitle } from "../model/title.ts";
import { useAi, useChatState } from "./ai-context.tsx";
import { LoadErrorBanner } from "./load-error.tsx";

/** 지난 대화 목록을 화면이 열릴 때마다 새로 읽는다. 이미 보이던 목록은 그대로 둔 채 바꾼다. */
function useFreshList() {
	const { store } = useAi();
	useEffect(() => void store.loadList(), [store]);
}

interface ConversationHistoryProps {
	/** 대화를 고른 뒤. */
	onPick?: () => void;
	/** 대화를 지울 수 있는지. 좁은 팝업에서는 고르기만 한다. */
	deletable?: boolean;
}

/** 지난 대화 목록과 그 상태들(불러오는 중 · 실패 · 비어 있음), 지우기 확인 창. */
export function ConversationHistory({ onPick, deletable = false }: ConversationHistoryProps) {
	const { store, api, m } = useAi();
	const { list, activeId, thread, run, deletingId, deleteError } = useChatState(store);
	const [target, setTarget] = useState({ id: "", title: "" });
	const [confirming, setConfirming] = useState(false);
	useFreshList();
	const now = Date.now();
	if (list.status === "error" && list.items.length === 0) {
		return <LoadErrorBanner title={m.listError} onRetry={() => void store.loadList()} />;
	}
	if (list.status !== "ready" && list.items.length === 0) {
		return (
			<div role="status" aria-label={m.loading}>
				<Skeleton corner="control" height="control" motion="delayed" />
			</div>
		);
	}
	return (
		<div className="flex flex-col gap-3">
			{deleteError === null ? null : <Banner tone="error">{formatAiError(deleteError, api.language)}</Banner>}
			{list.items.length === 0 ? (
				<p className="m-0 text-ink-soft text-type-menu">{m.listEmpty}</p>
			) : (
				<ConversationList label={m.history}>
					{list.items.map((item) => {
						const active = item.id === activeId;
						const title = conversationTitle(item, active ? thread.messages : [], api.language);
						return (
							<ConversationListItem
								key={item.id}
								title={title}
								time={shortTime(item.updatedAt, now, api.language)}
								selected={active}
								onSelect={() => {
									void store.open(item.id);
									onPick?.();
								}}
								onDelete={
									deletable
										? () => {
												setTarget({ id: item.id, title });
												setConfirming(true);
											}
										: undefined
								}
								deleteLabel={m.remove}
								deleteDisabled={deletingId !== null || (active && run !== null)}
							/>
						);
					})}
				</ConversationList>
			)}
			<ConfirmDialog
				open={confirming}
				onOpenChange={setConfirming}
				title={m.removeTitle}
				description={m.removeDescription(target.title)}
				confirmLabel={m.remove}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					// 지우는 동안에도 다른 대화를 볼 수 있게 창은 바로 닫고, 실패하면 목록 위에 알린다.
					setConfirming(false);
					void store.remove(target.id);
				}}
			/>
		</div>
	);
}
