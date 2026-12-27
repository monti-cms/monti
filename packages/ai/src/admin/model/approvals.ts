import { type DynamicToolUIPart, isToolUIPart, type ToolUIPart, type UIMessage } from "ai";

export type ToolPart = ToolUIPart | DynamicToolUIPart;
export type PendingApproval = Extract<ToolPart, { state: "approval-requested" }>;

/** 승인 요청마다 고른 답(`approvalId` → 승인 여부). */
export type Decisions = Readonly<Record<string, boolean>>;

function isPending(part: UIMessage["parts"][number]): part is PendingApproval {
	return isToolUIPart(part) && part.state === "approval-requested" && Boolean(part.approval?.id);
}

/** 아직 답하지 않은 도구 승인 요청들, 대화에 나온 순서대로. */
export function pendingApprovals(messages: readonly UIMessage[]): PendingApproval[] {
	return messages.flatMap((message) => message.parts.filter(isPending));
}

/** 승인 대기 요청을 모두 `change`로 바꾼 메시지들. 바뀌지 않은 메시지는 그대로 쓴다. */
function mapPending(messages: readonly UIMessage[], change: (part: PendingApproval) => ToolPart): UIMessage[] {
	return messages.map((message) =>
		message.parts.some(isPending)
			? { ...message, parts: message.parts.map((part) => (isPending(part) ? change(part) : part)) }
			: message,
	);
}

/** 고른 답을 승인 요청에 적은 메시지들. */
export function answerPending(messages: readonly UIMessage[], decisions: Decisions): UIMessage[] {
	return mapPending(messages, (part) => ({
		...part,
		state: "approval-responded",
		approval: { id: part.approval.id, approved: decisions[part.approval.id] === true },
	}));
}

/** 답하지 않고 새 메시지를 보낸 승인 요청들을 거절로 정리한다. 서버도 새 메시지를 받으면 같은 모양으로 저장한다. */
export function denyPending(messages: readonly UIMessage[]): UIMessage[] {
	return mapPending(messages, (part) => ({
		...part,
		state: "output-denied",
		approval: { id: part.approval.id, approved: false },
	}));
}
