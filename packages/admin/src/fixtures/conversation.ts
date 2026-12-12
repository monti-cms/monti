import type { Scenario } from "./scenarios.ts";

// Monti AI 대화의 데모 대본: 처음 열었을 때 이미 나눈 말, 본문에 표시한 제안, 새로 물을 때마다 차례로 돌아오는 답.
// 실제 AI 연결(AI SDK의 toolApproval 흐름)이 오기 전까지 패널과 편집 화면이 쓰는 데이터다.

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

/** 대화 글 한 편. `proposals`는 이 답이 본문에 표시한 제안의 id다. */
export interface ScriptTurn {
	id: string;
	from: "user" | "assistant";
	text: string;
	traces?: readonly ScriptTrace[];
	approvals?: readonly ScriptApproval[];
	proposals?: readonly string[];
}

/**
 * 본문 문단 하나에 건 제안. `at`은 문단 안의 글이다.
 * `replace`는 `at`을 지우고 `after`를 넣고(본문에 둘 다 보인다), `rewrite`는 `at`을 `after`로 고치고(밑줄만 보인다),
 * `insert`는 `at` 앞에 `after`를 넣는다(번호만 보인다).
 */
export interface ScriptProposal {
	id: string;
	number: number;
	/** 제안이 걸린 글의 주소. */
	slug: string;
	blockId: string;
	mode: "replace" | "rewrite" | "insert";
	at: string;
	after: string;
	label: string;
	reason: string;
	/** 카드에서 이어서 요청하면 차례로 돌아오는 답과 새 글. */
	followUps: readonly { text: string; after: string }[];
}

/** 글 설정 칸 하나에 건 제안(요약). */
export interface ScriptFieldProposal {
	slug: string;
	field: "summary";
	value: string;
}

/** 대본 한 벌. */
export interface ConversationScript {
	opening: readonly ScriptTurn[];
	proposals: readonly ScriptProposal[];
	fieldProposals: readonly ScriptFieldProposal[];
	replies: readonly Omit<ScriptTurn, "id" | "from">[];
}

const SLUG = "why-i-rebuilt";

const PROPOSALS: readonly ScriptProposal[] = [
	{
		id: "p1",
		number: 1,
		slug: SLUG,
		blockId: "why-1",
		mode: "replace",
		at: "이번에는 정말로 마지막이라고 몇 번이나 다짐했지만, 사실 그 다짐도 세 번째다.",
		after: "이번이 마지막이라는 다짐도 세 번째다.",
		label: "더 짧게",
		reason: "‘몇 번이나’와 ‘세 번째’가 같은 말을 되풀이해요. 횟수는 앞 문장에 이미 있어서 줄였어요.",
		followUps: [
			{
				text: "딱딱한 느낌만 덜었어요. 말투는 ‘~다’체 그대로예요.",
				after: "이번이 마지막이라는 다짐도, 벌써 세 번째다.",
			},
			{ text: "‘벌써’를 뺐어요.", after: "이번이 마지막이라는 다짐도 세 번째다." },
		],
	},
	{
		id: "p2",
		number: 2,
		slug: SLUG,
		blockId: "why-3",
		mode: "rewrite",
		at: "주소가 길고 읽기 어려웠고",
		after: "주소가 길고 알아보기 어려웠고",
		label: "고쳐 쓰기",
		reason: "‘읽기 어려웠고’는 글을 읽는 일과 헷갈려요. 주소 이야기라서 ‘알아보기’가 더 정확해요.",
		followUps: [{ text: "주소 이야기인 게 더 잘 보이게 했어요.", after: "글 주소가 길어 알아보기 어려웠고" }],
	},
	{
		id: "p3",
		number: 3,
		slug: SLUG,
		blockId: "why-4",
		mode: "insert",
		at: "받을지 말지는",
		after: "AI는 고칠 곳을 제안할 뿐이다. ",
		label: "문장 넣기",
		reason: "앞에 AI 이야기가 없어서 마지막 문장이 갑자기 나와요. 한 문장을 넣으면 흐름이 이어져요.",
		followUps: [{ text: "조금 더 부드럽게 바꿨어요.", after: "AI는 고칠 곳을 짚어 줄 뿐이다. " }],
	},
];

const OPENING: readonly ScriptTurn[] = [
	{ id: "u1", from: "user", text: "첫 문단 톤이 너무 무겁지 않아?" },
	{ id: "a1", from: "assistant", text: "무겁다기보다 담담해요. 이 글에는 지금 톤이 잘 맞아요." },
	{ id: "u2", from: "user", text: "어색한 문장이 있는지 봐 줄래?" },
	{ id: "a2", from: "assistant", text: "거의 없어요. 두 번째 문단 한 문장만 손보면 좋겠어요." },
	{ id: "u3", from: "user", text: "더 짧고 담백하게, 반복되는 말 줄이기" },
	{
		id: "a3",
		from: "assistant",
		text: "반복되는 곳 세 군데를 찾아서 본문에 표시했어요.",
		traces: [{ kind: "read", title: "글 «블로그를 다시 만든 이유» 읽음", description: "1.2초" }],
		proposals: PROPOSALS.map((proposal) => proposal.id),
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
				code: 'entries_list({ status: "draft" })\n→ 블로그를 다시 만든 이유 · 각주 달기 · 자주 묻는 것',
			},
		],
		approvals: [
			{ id: "r1-1", title: "«블로그를 다시 만든 이유» 발행", summary: "entries_publish · ko" },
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
	if (scenario === "empty") return { opening: [], proposals: [], fieldProposals: [], replies: REPLIES };
	return {
		opening: OPENING,
		proposals: PROPOSALS,
		fieldProposals: [
			{
				slug: SLUG,
				field: "summary",
				value: "세 번째로 블로그를 다시 만들며, 쓰기·옮기기·발행을 한곳에 모은 작은 CMS 이야기.",
			},
		],
		replies: REPLIES,
	};
}
