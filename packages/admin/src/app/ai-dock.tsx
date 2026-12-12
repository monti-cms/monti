import { Button, Icon, MontiEyes } from "@monti-cms/shared-ui";
import {
	AiChatPanel,
	ChatInput,
	ChatItem,
	ChatMessage,
	CodeBlock,
	CodeBlockContent,
	MontiLauncher,
	ToolApprovalCard,
	Tooltip,
	Trace,
	TraceCollapsible,
	TraceCollapsibleContent,
	TraceCollapsibleTrigger,
	TraceDescription,
	TraceIcon,
	TraceLine,
	TraceTitle,
} from "@monti-cms/ui";
import { BookOpen, type LucideIcon, PencilLine, Search, SquarePen } from "lucide-react";
import type { ScriptTrace } from "../fixtures/conversation.ts";
import { useMessages } from "../i18n/i18n.tsx";
import { type AiTurn, useAiDock } from "./ai-context.tsx";

// 오른쪽 끝 Monti AI 칸과, 화면 머리 끝에서 그것을 여닫는 눈 알약. 둘 다 앱의 AI 상태(`useAiDock`)를 읽는다.

const TRACE_ICON: Record<ScriptTrace["kind"], LucideIcon> = { read: BookOpen, search: Search, write: PencilLine };

function TraceRow({ trace }: { trace: ScriptTrace }) {
	const Glyph = TRACE_ICON[trace.kind];
	const line = (
		<TraceLine>
			<TraceIcon>
				<Glyph />
			</TraceIcon>
			<TraceTitle>{trace.title}</TraceTitle>
			{trace.description ? <TraceDescription>{trace.description}</TraceDescription> : null}
		</TraceLine>
	);
	if (trace.code === undefined) return line;
	return (
		<TraceCollapsible>
			<TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
			<TraceCollapsibleContent>
				<CodeBlock size="sm">
					<CodeBlockContent wrap maxHeight="sm">
						{trace.code}
					</CodeBlockContent>
				</CodeBlock>
			</TraceCollapsibleContent>
		</TraceCollapsible>
	);
}

function Turn({ turn, onAnswer }: { turn: AiTurn; onAnswer: (answer: "approved" | "rejected") => void }) {
	if (turn.from === "user") return <ChatMessage from="user">{turn.text}</ChatMessage>;
	return (
		<ChatMessage from="assistant" avatar={<MontiEyes size="sm" />}>
			{turn.traces?.length ? (
				<Trace>
					{turn.traces.map((trace) => (
						<TraceRow key={trace.title} trace={trace} />
					))}
				</Trace>
			) : null}
			<p className="m-0">{turn.text}</p>
			{turn.approvals?.length ? (
				<ToolApprovalCard
					items={turn.approvals}
					status={turn.answer ?? "pending"}
					onApprove={() => onAnswer("approved")}
					onReject={() => onAnswer("rejected")}
				/>
			) : null}
		</ChatMessage>
	);
}

/** 오른쪽 끝에 붙는 Monti AI 대화 패널: 새 대화 · 닫기, 나눈 말, 생각하는 알약, 보내기 칸. */
export function AiDock() {
	const t = useMessages().ai;
	const ai = useAiDock();
	return (
		<AiChatPanel
			title={t.title}
			onClose={ai.close}
			empty={ai.turns.length === 0 && !ai.thinking}
			emptyTitle={t.emptyTitle}
			emptyDescription={t.emptyDescription}
			suggestions={t.suggestions.map((label) => ({ label, onSelect: () => ai.send(label) }))}
			thinking={ai.thinking}
			thinkingLabel={t.thinking}
			headerActions={
				<Tooltip label={t.newChat}>
					<Button variant="quiet" size="sm" iconOnly aria-label={t.newChat} onClick={ai.reset}>
						<Icon icon={SquarePen} />
					</Button>
				</Tooltip>
			}
			footer={
				<ChatInput
					onSubmit={ai.send}
					streaming={ai.thinking}
					label={t.input}
					placeholder={t.placeholder}
					submitLabel={t.send}
					stopLabel={t.stop}
				/>
			}
		>
			{ai.turns.map((turn) => (
				<ChatItem key={turn.id} messageId={turn.id} scrollAnchor={turn.from === "user"}>
					<Turn turn={turn} onAnswer={(answer) => ai.answer(turn.id, answer)} />
				</ChatItem>
			))}
		</AiChatPanel>
	);
}

/** 화면 머리 끝의 Monti AI 알약(36px, 곁의 주요 버튼과 같은 높이). 기다리는 승인 수가 숫자 점으로 붙는다. */
export function AiLauncher() {
	const t = useMessages().ai;
	const ai = useAiDock();
	return (
		<Tooltip label={t.tooltip}>
			<MontiLauncher
				size="lg"
				ariaLabel={t.open}
				state={ai.thinking ? "thinking" : ai.pending > 0 ? "waiting" : "idle"}
				badgeCount={ai.pending}
				active={ai.open}
				onClick={ai.toggle}
			/>
		</Tooltip>
	);
}
