import type { ScriptFieldProposal, ScriptProposal, ScriptTurn } from "../../../fixtures/conversation.ts";

// Monti AI 패널의 상태 모양. 실제 AI 연결이 오기 전까지 답은 데모 대본(`ConversationScript`)에서 온다.

export type ApprovalAnswer = "pending" | "approved" | "rejected";

/** 패널에 선 대화 글 한 편: 대본의 글과 승인 카드의 답(선택 승인한 id 포함). */
export interface AiTurn extends ScriptTurn {
	answer?: ApprovalAnswer;
	approvedIds?: readonly string[];
}

/** 목록 · 미디어 등에서 AI로 넘긴 선택 맥락. */
export interface SelectionContext {
	label: string;
	count: number;
	ids: readonly string[];
}

export type ProposalStatus = "pending" | "accepted" | "rejected";

/** 제안 카드 속 대화 한 마디. 이어서 요청한 뒤의 답은 새 글(`after`)을 함께 가진다. */
export interface ProposalNote {
	from: "monti" | "me";
	text: string;
	after?: string;
	/** 말한 때(ms). */
	at: number;
}

/** 본문에 건 제안 하나의 지금 모습. `after`는 이어서 요청할 때마다 새 글로 바뀐다. */
export interface Proposal extends ScriptProposal {
	status: ProposalStatus;
	notes: ProposalNote[];
	/** 이어서 요청한 말에 답을 만드는 중. */
	thinking: boolean;
}

/** 글 설정 칸에 건 제안. */
export interface FieldProposal extends ScriptFieldProposal {
	status: ProposalStatus;
}

/** 지난 대화 한 편. */
export interface ConversationRecord {
	id: string;
	title: string;
	updatedAt: number;
	turns: readonly AiTurn[];
}
