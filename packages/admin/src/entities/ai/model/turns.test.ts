import { describe, expect, it } from "vitest";
import type { ConversationScript } from "../../../fixtures/conversation.ts";
import { answered, archived, openedHistory, pendingCount, scriptedReply, truncatedAt, withAnswers } from "./turns.ts";
import type { AiTurn, Proposal } from "./types.ts";

const approvals = [
	{ id: "x", title: "글 고치기" },
	{ id: "y", title: "글 발행" },
];

const script: ConversationScript = {
	opening: [
		{ id: "u1", from: "user", text: "요약해 줘" },
		{ id: "a1", from: "assistant", text: "고칠게요", approvals },
	],
	proposals: [],
	fieldProposals: [],
	replies: [{ text: "첫 답", approvals }, { text: "둘째 답" }],
};

const opening = withAnswers(script.opening);

describe("Monti AI 대화", () => {
	it("승인할 도구 실행이 있는 글만 답을 기다리는 상태로 시작한다", () => {
		expect(opening.map((turn) => turn.answer)).toEqual([undefined, "pending"]);
	});

	it("대본의 답을 차례로(끝나면 처음부터) 접두 id를 붙인 어시스턴트 글로 만든다", () => {
		const [first] = scriptedReply(script, 0, "s1");
		expect(first).toMatchObject({ id: "s1-a", from: "assistant", text: "첫 답", answer: "pending" });
		expect(first?.approvals?.map((item) => item.id)).toEqual(["s1-x", "s1-y"]);
		expect(scriptedReply(script, 3, "s2")[0]?.text).toBe("둘째 답");
		expect(scriptedReply({ ...script, replies: [] }, 0, "s3")).toEqual([]);
	});

	it("다시 만들 답부터 뒤를 지우고, 없는 id면 그대로 둔다", () => {
		expect(truncatedAt(opening, "a1").map((turn) => turn.id)).toEqual(["u1"]);
		expect(truncatedAt(opening, "u1")).toEqual([]);
		expect(truncatedAt(opening, "없음")).toBe(opening);
	});

	it("승인은 고른 id(주지 않으면 전부)를, 거절은 빈 목록을 남긴다", () => {
		expect(answered(opening, "a1", "approved", ["x"])[1]).toMatchObject({ answer: "approved", approvedIds: ["x"] });
		expect(answered(opening, "a1", "approved")[1]?.approvedIds).toEqual(["x", "y"]);
		expect(answered(opening, "a1", "approved")[0]).toBe(opening[0]);
		expect(answered(opening, "a1", "rejected")[1]).toMatchObject({ answer: "rejected", approvedIds: [] });
	});

	it("기다리는 수는 답하지 않은 도구 실행 수와 정하지 않은 본문 제안 수의 합이다", () => {
		const proposals = [{ status: "pending" }, { status: "accepted" }, { status: "rejected" }] as Proposal[];
		expect(pendingCount(opening, proposals)).toBe(3);
		expect(pendingCount(answered(opening, "a1", "rejected"), [])).toBe(0);
	});
});

describe("지난 대화 기록", () => {
	const turns: AiTurn[] = [{ id: "a", from: "assistant", text: "안녕하세요" }, ...opening];

	it("지금 대화를 첫 질문을 제목으로 기록 맨 앞에 남기고, 빈 대화는 남기지 않는다", () => {
		const history = archived([], turns, "h-1", 100);
		expect(history).toEqual([{ id: "h-1", title: "요약해 줘", updatedAt: 100, turns }]);
		expect(archived(history, [], "h-2", 200)).toBe(history);
		const noQuestion = archived([], [{ id: "a", from: "assistant", text: "" }], "h-3", 300);
		expect(noQuestion[0]?.title).toBe("대화");
		const long = archived([], [{ id: "u", from: "user", text: "가".repeat(60) }], "h-4", 400);
		expect(long[0]?.title).toBe("가".repeat(48));
	});

	it("기록은 최근 12편까지만 둔다", () => {
		let history = archived([], turns, "h-0", 0);
		for (let n = 1; n <= 12; n += 1) history = archived(history, turns, `h-${n}`, n);
		expect(history).toHaveLength(12);
		expect(history[0]?.id).toBe("h-12");
	});

	it("지난 대화를 열면 지금 대화를 기록에 남기고 연 대화는 기록에서 뺀다", () => {
		const past = archived([], [{ id: "old", from: "user", text: "예전 질문" }], "h-old", 1);
		const other = { id: "h-other", title: "남는 대화", updatedAt: 0, turns };
		const opened = openedHistory({ turns, history: [...past, other] }, "h-old", "h-now", 2);
		expect(opened.turns.map((turn) => turn.id)).toEqual(["old"]);
		expect(opened.history.map((record) => record.id)).toEqual(["h-now", "h-other"]);
		const chat = { turns, history: past };
		expect(openedHistory(chat, "없음", "h-x", 3)).toBe(chat);
	});
});
