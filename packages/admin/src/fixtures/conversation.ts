import type { Scenario } from "./scenarios.ts";

// Monti AI 대화의 데모 대본: 처음 열었을 때 이미 나눈 말과, 새로 물을 때마다 차례로 돌아오는 답.
// 실제 AI 연결(AI SDK의 toolApproval 흐름)이 오기 전까지 패널이 쓰는 데이터다.

/** AI가 한 일 한 줄(Trace). */
export interface ScriptTrace {
	kind: "read" | "search" | "write";
	title: string;
	/** 걸린 시간 · 찾은 수. */
	description?: string;
	/** 펼치면 보이는 도구 입력과 출력. */
	code?: string;
}

/** 승인을 기다리는 도구 실행 한 건. */
interface ScriptApproval {
	id: string;
	title: string;
	summary?: string;
}

/** 대화 글 한 편. */
export interface ScriptTurn {
	id: string;
	from: "user" | "assistant";
	text: string;
	traces?: readonly ScriptTrace[];
	approvals?: readonly ScriptApproval[];
}

/** 대본 한 벌: 처음 대화와 돌아가며 쓰는 답. */
export interface ConversationScript {
	opening: readonly ScriptTurn[];
	replies: readonly Omit<ScriptTurn, "id" | "from">[];
}

const OPENING: readonly ScriptTurn[] = [
	{ id: "u1", from: "user", text: "«Monti를 시작하며» 요약을 두 문장으로 줄이고, 태그에 «안내»를 더해 줘." },
	{
		id: "a1",
		from: "assistant",
		text: "본문 고칠 곳은 편집기 여백에 제안해 두었어요. 태그는 아래에서 승인해 주세요.",
		traces: [
			{ kind: "read", title: "글 «Monti를 시작하며» 읽음", description: "1.2초" },
			{
				kind: "search",
				title: "«안내» 태그 찾음",
				description: "1건",
				code: 'tags_search({ query: "안내" })\n→ 안내 (4편)',
			},
		],
		approvals: [{ id: "ap1", title: "«Monti를 시작하며»에 태그 «안내» 더하기", summary: "entries_update · 태그" }],
	},
];

const REPLIES: ConversationScript["replies"] = [
	{
		text: "초안으로 남은 글 세 편을 찾았어요. 발행하려면 아래에서 고른 것만 승인해 주세요.",
		traces: [
			{
				kind: "search",
				title: "초안 글 찾음",
				description: "3건",
				code: 'entries_list({ status: "draft" })\n→ 첫 글 쓰기 · 각주 달기 · 자주 묻는 것',
			},
		],
		approvals: [
			{ id: "r1-1", title: "«첫 글 쓰기» 발행", summary: "entries_publish · ko" },
			{ id: "r1-2", title: "«각주 달기» 발행", summary: "entries_publish · ko" },
			{ id: "r1-3", title: "«자주 묻는 것» 발행", summary: "entries_publish · ko" },
		],
	},
	{
		text: "태그 여덟 개 가운데 글이 하나뿐인 태그가 둘 있어요. 합칠지 알려 주세요.",
		traces: [{ kind: "read", title: "태그 8개 읽음", description: "0.4초" }],
	},
	{
		text: "말씀하신 대로 정리해 볼게요. 바꾸는 일은 실행 전에 꼭 승인을 받을게요.",
		traces: [{ kind: "write", title: "할 일 정리함", description: "0.2초" }],
	},
];

/** 시나리오의 대본. 빈 사이트는 나눈 말 없이 첫 질문 제안부터 선다. */
export function conversationOf(scenario: Scenario): ConversationScript {
	return { opening: scenario === "empty" ? [] : OPENING, replies: REPLIES };
}
