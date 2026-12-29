import {
	Button,
	ChatItem,
	ChatThread,
	EmptyState,
	FloatingPanel,
	Icon,
	MontiMotion,
	PageHeader,
	PageShell,
	Skeleton,
	ThinkingIndicator,
} from "@monti-cms/ui";
import { Plus } from "lucide-react";
import { useAi } from "./ai-context.tsx";
import { ChatMessages } from "./answer.tsx";
import { Composer, SettingsLink } from "./composer.tsx";
import { ConversationHistory } from "./conversation-history.tsx";
import { LoadError } from "./load-error.tsx";
import { chatGateOf, useAiSettings } from "./queries.ts";
import { useThread } from "./use-thread.ts";

/** 대화 칸: 불러오는 중 · 실패 · 글들. */
function ThreadArea() {
	const { store, m } = useAi();
	const { status, anchorId, thinking } = useThread();
	if (status === "error") return <LoadError title={m.threadError} onRetry={() => void store.reopen()} />;
	if (status === "loading") {
		return (
			<div role="status" aria-label={m.loading} className="mx-auto w-full max-w-155 flex-1 py-4">
				<Skeleton corner="control" height="control" motion="delayed" />
			</div>
		);
	}
	return (
		<div className="min-h-0 flex-1">
			<ChatThread column anchorId={anchorId} label={m.thread} latestLabel={m.latest}>
				<ChatMessages />
				{thinking ? (
					<ChatItem messageId="monti-thinking">
						<ThinkingIndicator label={m.thinking} />
					</ChatItem>
				) : null}
			</ChatThread>
		</div>
	);
}

/** 아직 나눈 말이 없는 대화. 보내기 칸 바로 위에 선다. */
function Greeting() {
	const { m } = useAi();
	return (
		<div className="flex flex-1 flex-col items-center justify-end gap-3 pb-5 text-center">
			<MontiMotion variant="logo" state="idle" size="lg" />
			<h2 className="m-0 text-type-heading">{m.greeting}</h2>
		</div>
	);
}

/** 대화와 보내기 칸. 첫 메시지를 보내 자리가 바뀌어도 보내기 칸은 새로 만들지 않아 초점이 남는다. */
function Conversation() {
	const { m } = useAi();
	const { empty } = useThread();
	const gate = chatGateOf(useAiSettings());
	if (empty && gate === "unset") {
		return (
			<div className="flex flex-1 items-center justify-center">
				<EmptyState
					illustration={<MontiMotion state="empty" size="lg" />}
					title={m.setupTitle}
					action={<SettingsLink variant="primary" />}
				/>
			</div>
		);
	}
	return (
		<>
			{empty ? <Greeting /> : <ThreadArea />}
			<div key="composer" className="mx-auto w-full max-w-155 flex-none pt-1">
				<Composer />
			</div>
			{empty ? <div className="flex-1" /> : null}
		</>
	);
}

/**
 * `에이전트` 페이지: 흰 판에 대화, 오른쪽 패널에 지난 대화. 대화 칸은 본문에 남은 높이를 다 쓰고 제 안에서 스크롤한다(판이 함께
 * 스크롤되지 않도록 높이를 갖지 않는 칸에 겹쳐 세운다).
 */
export function AgentPage() {
	const { store, m } = useAi();
	return (
		<PageShell
			flushBottom
			header={
				<PageHeader
					title={m.page}
					actions={
						<Button onClick={store.startNew}>
							<Icon icon={Plus} size="sm" />
							{m.newChat}
						</Button>
					}
				/>
			}
			sidePanelBeside
			sidePanel={
				<FloatingPanel title={m.history} width="sm">
					<ConversationHistory deletable />
				</FloatingPanel>
			}
		>
			<div className="relative flex-1">
				<div className="absolute inset-0 flex flex-col">
					<Conversation />
				</div>
			</div>
		</PageShell>
	);
}
