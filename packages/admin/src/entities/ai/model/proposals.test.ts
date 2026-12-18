import { describe, expect, it } from "vitest";
import type { ConversationScript, ScriptProposal } from "../../../fixtures/conversation.ts";
import {
	answeredFollowUp,
	askedFollowUp,
	initialFieldProposals,
	initialProposals,
	settled,
	settledField,
} from "./proposals.ts";

const proposal: ScriptProposal = {
	id: "p1",
	number: 1,
	slug: "post",
	blockId: "b1",
	mode: "rewrite",
	at: "이전 글",
	after: "새 글",
	label: "다듬기",
	reason: "더 짧게",
	followUps: [
		{ text: "더 줄였어요", after: "짧은 글" },
		{ text: "다시 바꿨어요", after: "다른 글" },
		{ text: "또 바꿨어요", after: "마지막 글" },
	],
};

const script: ConversationScript = {
	opening: [],
	proposals: [proposal, { ...proposal, id: "p2", followUps: [] }],
	fieldProposals: [
		{ slug: "post", field: "summary", value: "요약" },
		{ slug: "other", field: "summary", value: "다른 요약" },
	],
	replies: [],
};

describe("본문 제안", () => {
	const start = initialProposals(script, 10);

	it("정하지 않은 상태로, 제안 이유를 첫 마디로 시작한다", () => {
		expect(start[0]).toMatchObject({ status: "pending", thinking: false });
		expect(start[0]?.notes).toEqual([{ from: "monti", text: "더 짧게", after: "새 글", at: 10 }]);
	});

	it("받아들이거나 거절하면 그 제안만 바뀐다", () => {
		const next = settled(start, "p1", "accepted");
		expect(next.map((item) => item.status)).toEqual(["accepted", "pending"]);
	});

	it("이어서 요청하면 내 말을 남기고, 답은 물은 차례의 새 글로 제안을 바꾼다", () => {
		const asked = askedFollowUp(start, "p1", "더 줄여 줘", 20);
		expect(asked[0]).toMatchObject({ thinking: true });
		expect(asked[0]?.notes.at(-1)).toEqual({ from: "me", text: "더 줄여 줘", at: 20 });
		const first = answeredFollowUp(asked, script, "p1", 30);
		expect(first[0]).toMatchObject({ thinking: false, after: "짧은 글" });
		expect(first[0]?.notes.at(-1)).toEqual({ from: "monti", text: "더 줄였어요", after: "짧은 글", at: 30 });
		const second = answeredFollowUp(askedFollowUp(first, "p1", "또", 40), script, "p1", 50);
		expect(second[0]?.after).toBe("다른 글");
		expect(second[1]).toBe(first[1]);
	});

	it("대본에 이어지는 답이 없으면 생각 중만 끝낸다", () => {
		const asked = askedFollowUp(start, "p2", "다시", 20);
		const done = answeredFollowUp(asked, script, "p2", 30);
		expect(done[1]).toMatchObject({ thinking: false, after: "새 글" });
		expect(done[1]?.notes).toHaveLength(2);
	});
});

describe("글 설정 칸 제안", () => {
	it("정하지 않은 상태로 시작하고, 글과 칸이 맞는 제안만 정한다", () => {
		const start = initialFieldProposals(script);
		expect(start.map((item) => item.status)).toEqual(["pending", "pending"]);
		const next = settledField(start, "post", "summary", "rejected");
		expect(next.map((item) => item.status)).toEqual(["rejected", "pending"]);
	});
});
