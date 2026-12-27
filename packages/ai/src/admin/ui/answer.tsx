import { ChatItem, ChatMarkdown, ChatMessage, Trace, TraceIcon, TraceLine, TraceTitle } from "@monti-cms/ui";
import { getToolName, type UIMessage } from "ai";
import { BookOpen, CircleAlert, List, Wrench } from "lucide-react";
import type { ToolPart } from "../model/approvals.ts";
import { type AnswerBlock, answerBlocks, isToolRunning } from "../model/thread.ts";
import { textOf } from "../model/title.ts";
import { describeToolCall } from "../model/tools.ts";
import { useAi, useChatState } from "./ai-context.tsx";
import { ApprovalCard } from "./approval-card.tsx";

function toolIcon(name: string, failed: boolean) {
	if (failed) return <CircleAlert />;
	if (name.endsWith("_list")) return <List />;
	return name.endsWith("_get") ? <BookOpen /> : <Wrench />;
}

/** AI가 한 일 한 줄. `live`가 아니면(답을 멈췄거나 지난 대화) 끝나지 않은 일도 멈춘 줄로 보인다. */
function ToolLine({ part, live }: { part: ToolPart; live: boolean }) {
	const { api } = useAi();
	const name = getToolName(part);
	const words = describeToolCall(name, api.language);
	const failed = part.state === "output-error";
	const running = live && isToolRunning(part);
	const text = failed ? words.failed : running ? words.running : isToolRunning(part) ? words.title : words.done;
	return (
		<TraceLine status={failed ? "error" : running ? "running" : undefined}>
			<TraceIcon>{toolIcon(name, failed)}</TraceIcon>
			<TraceTitle>{text}</TraceTitle>
		</TraceLine>
	);
}

/** 한 일들. 일하는 동안에는 줄마다 펼쳐 두고, 끝난 일이 둘 이상이면 `한 일 N가지`로 접는다. */
function ToolTrace({ tools, live }: { tools: readonly ToolPart[]; live: boolean }) {
	const { m } = useAi();
	const lines = tools.map((part) => <ToolLine key={part.toolCallId} part={part} live={live} />);
	const folded = tools.length > 1 && !live;
	return <Trace summary={folded ? m.actionsDone(tools.length) : undefined}>{lines}</Trace>;
}

/** 승인한 뒤 실패한 일은 접힌 승인 상자 아래에 한 줄로 알린다. */
function BlockApprovals({ approvals }: { approvals: readonly ToolPart[] }) {
	const failed = approvals.filter((part) => part.state === "output-error");
	return (
		<>
			{approvals.map((part) => (
				<ApprovalCard key={part.toolCallId} part={part} />
			))}
			{failed.length === 0 ? null : <ToolTrace tools={failed} live />}
		</>
	);
}

function Block({ block, live }: { block: AnswerBlock; live: boolean }) {
	const { m } = useAi();
	return (
		<ChatMessage
			from="assistant"
			before={block.tools.length === 0 ? undefined : <ToolTrace tools={block.tools} live={live} />}
			after={block.approvals.length === 0 ? undefined : <BlockApprovals approvals={block.approvals} />}
		>
			{block.text === "" ? undefined : (
				<ChatMarkdown copyLabel={m.copy} copiedLabel={m.copied}>
					{block.text}
				</ChatMarkdown>
			)}
		</ChatMessage>
	);
}

/** AI의 답 한 편. 마지막 토막만 아직 자라는 중일 수 있다. */
function Answer({ message, live }: { message: UIMessage; live: boolean }) {
	const blocks = answerBlocks(message);
	return (
		<div className="flex flex-col gap-3">
			{blocks.map((block) => (
				<Block key={block.at} block={block} live={live && block === blocks.at(-1) && block.text === ""} />
			))}
		</div>
	);
}

/** 대화 글들. `Monti` 팝업과 `에이전트` 페이지의 대화 칸이 함께 쓴다. */
export function ChatMessages() {
	const { store } = useAi();
	const { run, thread } = useChatState(store);
	return thread.messages.map((message, index) => {
		const live = run === "streaming" && index === thread.messages.length - 1;
		if (message.role === "assistant" && answerBlocks(message).length === 0) return null;
		return (
			<ChatItem key={message.id} messageId={message.id}>
				{message.role === "user" ? (
					<ChatMessage from="user">{textOf(message)}</ChatMessage>
				) : (
					<Answer message={message} live={live} />
				)}
			</ChatItem>
		);
	});
}
