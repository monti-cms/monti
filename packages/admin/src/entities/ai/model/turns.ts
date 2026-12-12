import type { ConversationScript, ScriptTurn } from "../../../fixtures/conversation.ts";
import type { AiTurn, ApprovalAnswer, ConversationRecord, Proposal } from "./types.ts";

// 대화 글과 지난 대화 기록의 상태 전이. 시각(`now`)과 새 id는 부르는 쪽이 넘긴다.

/** 기록에 남기는 지난 대화의 최대 수. */
const HISTORY_LIMIT = 12;

/** 제목으로 쓰는 첫 질문의 최대 글자 수. */
const TITLE_LENGTH = 48;

/** 승인할 도구 실행이 있는 글은 답을 기다리는 상태(`pending`)로 시작한다. */
export const withAnswers = (turns: readonly ScriptTurn[]): AiTurn[] =>
	turns.map((turn) => (turn.approvals?.length ? { ...turn, answer: "pending" } : turn));

/** 대본의 `index`번째 답(끝나면 처음부터 돈다)을 `prefix`가 붙은 id의 어시스턴트 글로. 답이 없는 대본이면 빈 목록. */
export function scriptedReply(script: ConversationScript, index: number, prefix: string): AiTurn[] {
	const reply = script.replies[index % script.replies.length];
	if (reply === undefined) return [];
	const approvals = reply.approvals?.map((item) => ({ ...item, id: `${prefix}-${item.id}` }));
	return withAnswers([{ ...reply, approvals, id: `${prefix}-a`, from: "assistant" }]);
}

/** `turnId` 글부터 뒤를 지운다(그 답을 다시 만들 때). 없는 id면 그대로. */
export function truncatedAt(turns: readonly AiTurn[], turnId: string): readonly AiTurn[] {
	const at = turns.findIndex((turn) => turn.id === turnId);
	return at < 0 ? turns : turns.slice(0, at);
}

/** 승인 카드에 답한다. 승인이면 고른 id(주지 않으면 전부)를, 거절이면 빈 목록을 승인한 것으로 남긴다. */
export function answered(
	turns: readonly AiTurn[],
	turnId: string,
	answer: Exclude<ApprovalAnswer, "pending">,
	chosenIds?: readonly string[],
): AiTurn[] {
	return turns.map((turn) => {
		if (turn.id !== turnId) return turn;
		const approvedIds = answer === "approved" ? (chosenIds ?? turn.approvals?.map((item) => item.id)) : [];
		return { ...turn, answer, approvedIds };
	});
}

/** 결정을 기다리는 수: 답하지 않은 승인 카드의 도구 실행 수와, 아직 정하지 않은 본문 제안 수. */
export function pendingCount(turns: readonly AiTurn[], proposals: readonly Proposal[]): number {
	const approvals = turns.reduce(
		(sum, turn) => sum + (turn.answer === "pending" ? (turn.approvals?.length ?? 0) : 0),
		0,
	);
	return approvals + proposals.filter((proposal) => proposal.status === "pending").length;
}

/** 지금 대화를 기록 맨 앞에 남긴다. 제목은 첫 질문(없으면 첫 글)이고, 기록은 최근 것부터 정해진 수까지만 둔다. */
export function archived(
	history: readonly ConversationRecord[],
	current: readonly AiTurn[],
	id: string,
	now: number,
): readonly ConversationRecord[] {
	if (current.length === 0) return history;
	const first = current.find((turn) => turn.from === "user")?.text ?? current[0]?.text ?? "";
	const record = { id, title: first.slice(0, TITLE_LENGTH) || "대화", updatedAt: now, turns: current };
	return [record, ...history].slice(0, HISTORY_LIMIT);
}

/** 패널의 대화: 지금 나누는 글과 지난 대화 기록. */
export interface ChatState {
	turns: readonly AiTurn[];
	history: readonly ConversationRecord[];
}

/** 지난 대화 `id`를 다시 연다: 지금 대화는 기록에 남기고, 연 대화는 기록에서 뺀다. 없는 id면 그대로. */
export function openedHistory(chat: ChatState, id: string, archiveId: string, now: number): ChatState {
	const picked = chat.history.find((item) => item.id === id);
	if (picked === undefined) return chat;
	const rest = chat.history.filter((item) => item.id !== id);
	return { turns: [...picked.turns], history: archived(rest, chat.turns, archiveId, now) };
}
