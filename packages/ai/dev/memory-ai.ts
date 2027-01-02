import { isToolUIPart, readUIMessageStream, type UIMessage, type UIMessageChunk } from "ai";
import type { MemoryClient } from "../../admin/src/shared/api/memory-client.ts";
import type { AiClientConversationDetail, AiFetch } from "../src/client/types.ts";
import type { AiSettings, ToolApprovalDecision } from "../src/run/types.ts";

// 서버 없이 도는 `/api/ai`. 정해 둔 답을 낱말씩 흘려보낸다. 메시지에 `발행` · `휴지통`이 있으면 승인을 묻고, 승인하면 메모리의
// 글을 정말로 바꾼다. `오류`가 있으면 답하다 실패한다.

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;

const OPENAI_MODELS = [
	{ id: "gpt-5", name: "GPT-5" },
	{ id: "gpt-5-mini", name: "GPT-5 mini" },
];
/** `OpenAI 호환` 데모 키(Kimi)의 모델. */
const COMPATIBLE_MODELS = [{ id: "kimi-k2-0905-preview" }, { id: "kimi-latest" }];

const ANSWER = `최근 글을 살펴봤어요. **고칠 만한 글**은 두 편이에요.

1. 요약이 비어 있는 글
2. 대표 이미지가 없는 글

발행 전에는 \`slug\`도 한 번 확인해 주세요.`;

type Entry = ReturnType<MemoryClient["getSnapshot"]>["entries"][number];

const text = (role: "user" | "assistant", value: string): UIMessage => ({
	id: crypto.randomUUID(),
	role,
	parts: [{ type: "text", text: value }],
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

const failed = (status: number, code: string) => json({ error: { code, message: "데모 오류" } }, status);

function* words(value: string): Generator<UIMessageChunk> {
	const id = crypto.randomUUID();
	yield { type: "text-start", id };
	for (const delta of value.split(/(?<=\s)/)) yield { type: "text-delta", id, delta };
	yield { type: "text-end", id };
}

function conversation(title: string, ago: number, messages: UIMessage[]): AiClientConversationDetail {
	const at = new Date(Date.now() - ago).toISOString();
	return { id: crypto.randomUUID(), title, createdAt: at, updatedAt: at, messages };
}

function askApproval(toolName: string, input: object): UIMessageChunk[] {
	const toolCallId = crypto.randomUUID();
	return [
		{ type: "tool-input-available", toolCallId, toolName, input, dynamic: true },
		{ type: "tool-approval-request", toolCallId, approvalId: crypto.randomUUID() },
	];
}

/** 새 메시지에 답하는 조각들. */
function* reply(message: string, entry: Entry): Generator<UIMessageChunk> {
	if (message.includes("오류")) {
		yield { type: "error", errorText: "AI 응답을 만드는 중 오류가 났습니다" };
	} else if (message.includes("발행")) {
		yield* words("내용을 확인했어요. 아래 글을 발행할까요?");
		yield* askApproval("entries_publish", { id: entry.id, locale: entry.locale });
	} else if (message.includes("휴지통")) {
		yield* askApproval("trash_move", { ids: [entry.id] });
	} else {
		const toolCallId = crypto.randomUUID();
		yield {
			type: "tool-input-available",
			toolCallId,
			toolName: "entries_list",
			input: { collection: entry.collection },
			dynamic: true,
		};
		yield { type: "tool-output-available", toolCallId, output: { items: [], total: 0 }, dynamic: true };
		yield* words(ANSWER);
	}
}

/** 고른 답을 적은 메시지. */
function answered(message: UIMessage, approvals: ToolApprovalDecision[]): UIMessage {
	const parts = message.parts.map((part) => {
		if (!isToolUIPart(part) || part.state !== "approval-requested") return part;
		const approved = approvals.some((item) => item.approvalId === part.approval.id && item.approved);
		return { ...part, state: "approval-responded" as const, approval: { ...part.approval, approved } };
	});
	return { ...message, parts };
}

/** `/api/ai`를 흉내 내는 `fetch`. */
export function createMemoryAi(client: MemoryClient): AiFetch {
	const { entries, keys } = client.getSnapshot();
	const [entry] = entries;
	const openai = keys.find((key) => key.service === "openai");
	let settings: AiSettings = openai ? { keyId: openai.id, model: "gpt-5" } : { keyId: null, model: null };
	let conversations = [
		conversation("이번 주 발행 일정", 25 * MINUTE, [text("user", "이번 주 발행 일정"), text("assistant", ANSWER)]),
		conversation("", 3 * DAY, [text("user", "소개 글 다듬기"), text("assistant", "어떤 점을 바꾸고 싶으세요?")]),
		conversation("오래된 글 가운데 제목이 길어서 한 줄에 다 들어가지 않는 대화", 20 * DAY, [
			text("user", "오래된 글"),
			text("assistant", "세 편을 찾았어요."),
		]),
	];
	const summary = ({ messages: _, ...rest }: AiClientConversationDetail) => rest;
	const find = (id: string) => conversations.find((item) => item.id === id);

	/** 승인한 도구를 정말로 실행하고 결과를 알린다. */
	async function* execute(
		message: UIMessage | undefined,
		approvals: ToolApprovalDecision[],
	): AsyncGenerator<UIMessageChunk> {
		for (const part of message?.parts.filter(isToolUIPart) ?? []) {
			const answer = approvals.find((item) => item.approvalId === part.approval?.id);
			if (answer === undefined || part.type !== "dynamic-tool") continue;
			const { toolCallId, toolName, input } = part;
			if (!answer.approved) {
				yield { type: "tool-output-denied", toolCallId };
				continue;
			}
			const [resource, action] = toolName.split("_");
			try {
				yield { type: "tool-output-available", toolCallId, output: await client.call({ resource, action }, input) };
			} catch {
				yield { type: "tool-output-error", toolCallId, errorText: "실행하지 못했습니다" };
			}
		}
		yield* words(approvals.every((item) => item.approved) ? "마쳤어요." : "알겠어요. 그대로 둘게요.");
	}

	async function run(init: RequestInit): Promise<Response> {
		const { conversationId, message, approvals } = JSON.parse(String(init.body)) as {
			conversationId: string;
			message?: string;
			approvals?: ToolApprovalDecision[];
		};
		const found = find(conversationId);
		if (found === undefined) return failed(404, "NOT_FOUND");
		if (message !== undefined) found.messages = [...found.messages, text("user", message)];
		found.updatedAt = new Date().toISOString();
		const chunks = message === undefined ? execute(found.messages.at(-1), approvals ?? []) : reply(message, entry);
		const last = found.messages.at(-1);
		const resumed = last?.role === "assistant" ? answered(last, approvals ?? []) : undefined;
		const earlier = resumed ? found.messages.slice(0, -1) : found.messages;
		const stream = new ReadableStream<UIMessageChunk>({
			async start(controller) {
				await pause(600);
				controller.enqueue({ type: "start", messageId: resumed?.id ?? crypto.randomUUID() });
				for await (const chunk of chunks) {
					if (init.signal?.aborted) break;
					controller.enqueue(chunk);
					await pause(60);
				}
				controller.enqueue({ type: "finish" });
				controller.close();
			},
		});
		const [sent, kept] = stream.tee();
		void (async () => {
			for await (const answer of readUIMessageStream({ stream: kept, message: resumed })) {
				found.messages = [...earlier, structuredClone(answer)];
			}
		})();
		const lines = new TransformStream<UIMessageChunk, string>({
			transform: (chunk, controller) => controller.enqueue(`data: ${JSON.stringify(chunk)}\n\n`),
		});
		return new Response(sent.pipeThrough(lines).pipeThrough(new TextEncoderStream()));
	}

	async function conversationsRoute(method: string, id: string | undefined, init: RequestInit): Promise<Response> {
		if (id === undefined) {
			if (method === "GET") return json(conversations.map(summary));
			const created = conversation(JSON.parse(String(init.body ?? "{}")).title ?? "", 0, []);
			conversations = [created, ...conversations];
			return json(summary(created), 201);
		}
		const found = find(id);
		if (found === undefined) return failed(404, "NOT_FOUND");
		if (method === "GET") return json(found);
		conversations = conversations.filter((item) => item !== found);
		return new Response(null, { status: 204 });
	}

	return async (input, init = {}) => {
		const [path, query] = String(input).split("?");
		const [route, id] = path.replace("/api/ai/", "").split("/");
		if (route === "run") return run(init);
		await pause(150);
		if (route === "conversations") return conversationsRoute(init.method ?? "GET", id, init);
		if (route === "models") {
			const keyId = new URLSearchParams(query).get("keyId");
			const key = client.getSnapshot().keys.find((item) => item.id === keyId);
			return json(key?.service === "openai-compatible" ? COMPATIBLE_MODELS : OPENAI_MODELS);
		}
		if (init.method === "PATCH") settings = JSON.parse(String(init.body)) as AiSettings;
		return json(settings);
	};
}
