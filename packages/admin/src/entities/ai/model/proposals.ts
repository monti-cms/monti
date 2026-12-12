import type { ConversationScript } from "../../../fixtures/conversation.ts";
import type { FieldProposal, Proposal, ProposalStatus } from "./types.ts";

// 본문 제안과 글 설정 칸 제안의 상태 전이. 시각(`now`)은 부르는 쪽이 넘긴다.

type Decision = Exclude<ProposalStatus, "pending">;

/** 대본의 본문 제안: 정하지 않은 상태로, 제안 이유를 첫 마디로 시작한다. */
export function initialProposals(script: ConversationScript, now: number): Proposal[] {
	return script.proposals.map((proposal) => ({
		...proposal,
		status: "pending",
		thinking: false,
		notes: [{ from: "monti", text: proposal.reason, after: proposal.after, at: now }],
	}));
}

/** 대본의 글 설정 칸 제안: 정하지 않은 상태로 시작한다. */
export const initialFieldProposals = (script: ConversationScript): FieldProposal[] =>
	script.fieldProposals.map((proposal) => ({ ...proposal, status: "pending" }));

/** 제안 하나를 받아들이거나 거절한다. */
export const settled = (proposals: readonly Proposal[], id: string, status: Decision): Proposal[] =>
	proposals.map((proposal) => (proposal.id === id ? { ...proposal, status } : proposal));

/** 제안 카드에서 이어서 요청한다: 내 말을 남기고 답을 만드는 중으로. */
export const askedFollowUp = (proposals: readonly Proposal[], id: string, text: string, now: number): Proposal[] =>
	proposals.map((proposal) =>
		proposal.id === id
			? { ...proposal, thinking: true, notes: [...proposal.notes, { from: "me", text, at: now }] }
			: proposal,
	);

/** 이어서 요청한 말에 대본의 다음 답(물은 횟수 차례, 끝나면 처음부터)을 달고 제안 글을 그 답의 새 글로 바꾼다. */
export function answeredFollowUp(
	proposals: readonly Proposal[],
	script: ConversationScript,
	id: string,
	now: number,
): Proposal[] {
	const followUps = script.proposals.find((proposal) => proposal.id === id)?.followUps ?? [];
	return proposals.map((proposal) => {
		if (proposal.id !== id) return proposal;
		const asked = proposal.notes.filter((note) => note.from === "me").length;
		const reply = followUps[(asked - 1) % followUps.length];
		if (reply === undefined) return { ...proposal, thinking: false };
		const note = { from: "monti" as const, text: reply.text, after: reply.after, at: now };
		return { ...proposal, thinking: false, after: reply.after, notes: [...proposal.notes, note] };
	});
}

/** 글(`slug`)의 설정 칸 하나에 건 제안을 받아들이거나 거절한다. */
export const settledField = (
	proposals: readonly FieldProposal[],
	slug: string,
	field: FieldProposal["field"],
	status: Decision,
): FieldProposal[] =>
	proposals.map((proposal) =>
		proposal.slug === slug && proposal.field === field ? { ...proposal, status } : proposal,
	);
