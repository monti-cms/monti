import { randomUUID } from "node:crypto";
import { MontiError } from "@monti-cms/core";
import {
	convertToModelMessages,
	isToolUIPart,
	type LanguageModel,
	stepCountIs,
	streamText,
	toUIMessageStream,
	type UIMessage,
	type UIMessageChunk,
} from "ai";
import { conversationKey, deleteConversation, getConversation, saveMessages } from "../db/conversations";
import { getModelSelection } from "../db/settings";
import { storedModel } from "../providers/models";
import { startedApprovalTools } from "./started-tools";
import type { AiEngine, AiRunInput, ToolApprovalDecision } from "./types";

type Part = UIMessage["parts"][number];

/** 저장형 대화의 실행 입력: 새 메시지 또는 승인 결정. */
type StoredInput = Exclude<AiRunInput, { messages: readonly UIMessage[] }>;

/** 한 번의 저장형 실행: 모델, 모델에 넘길 메시지들, 대화, 실행을 멈추는 신호. */
interface Turn {
	model: LanguageModel;
	messages: UIMessage[];
	conversationId: string;
	signal: AbortSignal;
}

/** 새 메시지가 와서 응답하지 않은 승인 요청을 거절로 확정할 때의 사유. */
const SUPERSEDED = "새 메시지를 보내 승인 요청이 취소되었습니다";

/** 승인한 도구가 결과 없이 중단되었던 것을 오류로 확정할 때의 오류 글. */
const INTERRUPTED = "도구 실행이 중단되어 결과가 없습니다";

/** 지금 실행 중이거나 지우는 중인 저장형 대화의 잠금 토큰. 단일 서버 프로세스 기준이다. */
const activeConversations = new Map<string, symbol>();

/** 대화 `id`를 실행 중으로 잠그고 그 토큰을 돌려준다. 이미 실행 중이면 `CONFLICT`다. */
function acquire(id: string): symbol {
	if (activeConversations.has(id)) throw new MontiError("CONFLICT", "이 대화는 지금 실행 중입니다");
	const token = Symbol(id);
	activeConversations.set(id, token);
	return token;
}

/** `token`이 소유한 잠금만 푼다. 다른 실행이 새로 건 잠금은 건드리지 않는다. */
function release(id: string, token: symbol): void {
	if (activeConversations.get(id) === token) activeConversations.delete(id);
}

/** 대화를 지운다. 실행 중인 대화면 `CONFLICT`다. */
export async function deleteIdleConversation(engine: Pick<AiEngine, "db">, id: string): Promise<void> {
	const key = conversationKey(id);
	const token = acquire(key);
	try {
		await deleteConversation(engine.db, key);
	} finally {
		release(key, token);
	}
}

/** `streamText`의 오류 콜백: 기본 동작인 `console.error` 출력(공급자 원본 오류에 키가 담길 수 있다)을 막는다. 오류는 스트림으로 전달된다. */
function ignoreError(): void {}

/** 스트림의 오류 글: `MontiError`의 메시지만 보이고, 그 밖의 내부·공급자 오류는 일반 문구로 가린다. */
function safeStreamError(error: unknown): string {
	return error instanceof MontiError ? error.message : "AI 응답을 만드는 중 오류가 났습니다";
}

/** 사이트 기본 키·모델로 부르는 언어 모델. 기본 키나 모델이 비어 있으면 `BAD_REQUEST`다. */
async function defaultModel(engine: AiEngine): Promise<LanguageModel> {
	const { keyId, model, target } = await getModelSelection(engine.db);
	if (keyId === null || model === null || target === null)
		throw new MontiError("BAD_REQUEST", "기본 AI 키와 모델이 설정되지 않았습니다");
	return storedModel({ db: engine.db, monti: engine.monti, keyId, model, target });
}

/** 이번 실행의 모델: `keyId`·`model`을 함께 넘겼으면 그 키·모델, 둘 다 생략했으면 사이트 기본값. 하나만 넘기면 `BAD_REQUEST`다. */
async function modelFor(engine: AiEngine, input: { keyId?: string; model?: string }): Promise<LanguageModel> {
	if (input.keyId === undefined && input.model === undefined) return defaultModel(engine);
	if (input.keyId === undefined || input.model === undefined) {
		throw new MontiError("BAD_REQUEST", "`keyId`와 `model`은 함께 지정해야 합니다");
	}
	return storedModel({ db: engine.db, monti: engine.monti, keyId: input.keyId, model: input.model });
}

/**
 * 대화를 실행해 `UIMessageChunk` 스트림을 돌려준다. `messages`만 넘기면 저장하지 않고 CMS 도구 없이 실행한다. `conversationId`를
 * 넘기면 대화를 잠그고 저장된 메시지에 새 메시지나 승인 결정을 더해 실행하며, 스트림과 시작한 승인 작업의 결과 저장이 끝나면 잠금을 푼다.
 */
export async function run(engine: AiEngine, input: AiRunInput): Promise<ReadableStream<UIMessageChunk>> {
	if ("messages" in input) return ephemeral(engine, input);
	const key = conversationKey(input.conversationId);
	const token = acquire(key);
	try {
		return await stored(engine, input, key, token);
	} catch (error) {
		release(key, token);
		throw error;
	}
}

/** 저장하지 않는 임시 대화: CMS 도구 없이 `messages`에 이어 답한다. */
async function ephemeral(engine: AiEngine, input: Extract<AiRunInput, { messages: unknown }>) {
	const model = await modelFor(engine, input);
	const messages = [...input.messages];
	const prompt = await convertToModelMessages(messages, { ignoreIncompleteToolCalls: true });
	const controller = new AbortController();
	const signal = input.signal === undefined ? controller.signal : AbortSignal.any([controller.signal, input.signal]);
	const result = streamText({ model, messages: prompt, abortSignal: signal, onError: ignoreError });
	const stream = toUIMessageStream({
		stream: result.fullStream,
		originalMessages: messages,
		generateMessageId: randomUUID,
		onError: safeStreamError,
	});
	return guarded(
		stream,
		controller,
		() => Promise.resolve(),
		() => undefined,
		input.signal,
	);
}

/** 저장형 대화 `key`: 새 메시지나 승인 결정을 반영해 먼저 저장한 뒤 실행한다. 잠금은 저장과 종료가 끝날 때 풀린다. */
async function stored(
	engine: AiEngine,
	input: StoredInput,
	key: string,
	token: symbol,
): Promise<ReadableStream<UIMessageChunk>> {
	const model = await modelFor(engine, input);
	const conversation = await getConversation(engine.db, key);
	const messages =
		"approvals" in input
			? answered(conversation.messages, input.approvals)
			: continued(conversation.messages, input.message);
	input.signal?.throwIfAborted();
	const changes = messages.flatMap((message, position) =>
		message === conversation.messages[position] ? [] : [{ message, position }],
	);
	await saveMessages(engine.db, conversation.id, changes);
	const controller = new AbortController();
	const signal = input.signal === undefined ? controller.signal : AbortSignal.any([controller.signal, input.signal]);
	const turn = { model, messages, conversationId: conversation.id, signal };
	const { stream, waitSaved, hasStarted } = await streamed(engine, turn);
	return guarded(stream, controller, waitSaved, () => release(key, token), input.signal, hasStarted);
}

/** 도구와 승인 정책을 붙여 실행하고, 스트림이 끝나면 갱신된 메시지들을 저장한다. */
async function streamed(engine: AiEngine, turn: Turn) {
	const { toolApproval } = engine.built;
	const approvals = startedApprovalTools(engine.built.tools, turn.messages, turn.signal, safeStreamError);
	const result = streamText({
		model: turn.model,
		messages: await convertToModelMessages(turn.messages, { ignoreIncompleteToolCalls: true }),
		tools: approvals.tools,
		toolApproval,
		stopWhen: stepCountIs(20),
		toolCallConcurrency: 1,
		abortSignal: turn.signal,
		onError: ignoreError,
	});
	const { onEnd, waitSaved } = turnPersistence(engine, turn, approvals.reconcile);
	const stream = toUIMessageStream({
		stream: result.fullStream,
		tools: approvals.tools,
		originalMessages: turn.messages,
		generateMessageId: randomUUID,
		onError: safeStreamError,
		onEnd,
	});
	return { stream, waitSaved, hasStarted: approvals.hasStarted };
}

/** SDK 응답과 실제 시작한 승인 도구 결과를 한 곳에서 저장한다. 취소가 onEnd를 건너뛰어도 승인 결과는 남긴다. */
function turnPersistence(engine: AiEngine, turn: Turn, reconcile: (messages: UIMessage[]) => Promise<UIMessage[]>) {
	let saving: Promise<void> | undefined;
	async function save(event?: { messages: UIMessage[]; responseMessage: UIMessage }): Promise<void> {
		const messages = event?.messages ?? turn.messages;
		const reconciled = await reconcile(messages);
		const changes = reconciled.flatMap((message, position) =>
			message === messages[position] && event?.responseMessage.id !== message.id ? [] : [{ message, position }],
		);
		if (changes.length > 0) await saveMessages(engine.db, turn.conversationId, changes);
	}
	function onEnd(event: { messages: UIMessage[]; responseMessage: UIMessage }) {
		saving ??= save(event);
		return saving;
	}
	function waitSaved() {
		saving ??= save();
		return saving;
	}
	return { onEnd, waitSaved };
}

/**
 * `stream`을 그대로 전달하되, 끝나면(완료·오류·외부 신호·소비자 취소) 저장까지 마친 뒤 잠금을 한 번만 푼다.
 */
function streamLifetime(
	reader: ReadableStreamDefaultReader<UIMessageChunk>,
	controller: AbortController,
	waitSaved: () => Promise<void>,
	unlock: () => void,
	external?: AbortSignal,
) {
	let finishing: Promise<void> | undefined;
	let cancellation: Promise<void> | undefined;
	async function finalize(): Promise<void> {
		external?.removeEventListener("abort", onAbort);
		await cancellation;
		await waitSaved().catch(() => undefined);
		unlock();
	}
	function finish(): Promise<void> {
		finishing ??= finalize();
		return finishing;
	}
	function stop(reason: unknown): Promise<void> {
		controller.abort(reason);
		cancellation ??= reader.cancel(reason).catch(() => undefined);
		return finish();
	}
	function onAbort(): void {
		void stop(external?.reason);
	}
	external?.addEventListener("abort", onAbort, { once: true });
	if (external?.aborted) onAbort();
	return { finish, stop };
}

function guarded(
	stream: ReadableStream<UIMessageChunk>,
	controller: AbortController,
	waitSaved: () => Promise<void>,
	unlock: () => void,
	external?: AbortSignal,
	hasStarted: () => boolean = () => false,
): ReadableStream<UIMessageChunk> {
	const reader = stream.getReader();
	const { finish, stop } = streamLifetime(reader, controller, waitSaved, unlock, external);
	async function pull(out: ReadableStreamDefaultController<UIMessageChunk>): Promise<void> {
		try {
			const next = await reader.read();
			if (!next.done) return out.enqueue(next.value);
			if (controller.signal.aborted && hasStarted()) {
				out.close();
				void finish();
				return;
			}
			await finish();
			out.close();
		} catch (error) {
			await finish();
			out.error(error instanceof MontiError ? error : new Error(safeStreamError(error)));
		}
	}
	async function cancel(reason: unknown): Promise<void> {
		await stop(reason);
	}
	return new ReadableStream<UIMessageChunk>({ pull, cancel });
}

/**
 * 승인 결정을 대기 중인 도구 파트에 반영한 메시지들. 빈 결정, 같은 `approvalId`의 중복, 대기 중인 요청과 맞지 않는(없거나 빠진)
 * `approvalId`는 `BAD_REQUEST`, 이미 응답한 `approvalId`는 `CONFLICT`다.
 */
function answered(messages: UIMessage[], approvals: readonly ToolApprovalDecision[]): UIMessage[] {
	const ids = approvals.map((decision) => decision.approvalId);
	if (ids.length === 0) throw new MontiError("BAD_REQUEST", "승인 결정이 비어 있습니다");
	if (new Set(ids).size !== ids.length) throw new MontiError("BAD_REQUEST", "같은 `approvalId`가 두 번 들어 있습니다");
	const parts = messages.flatMap((message) => message.parts.filter(isToolUIPart));
	const pending = parts.filter((part) => part.state === "approval-requested").map((part) => part.approval.id);
	const answeredIds = parts.filter((part) => part.state !== "approval-requested").map((part) => part.approval?.id);
	if (ids.some((id) => answeredIds.includes(id))) throw new MontiError("CONFLICT", "이미 응답한 승인 요청입니다");
	if (ids.length !== pending.length || ids.some((id) => !pending.includes(id))) {
		throw new MontiError("BAD_REQUEST", "대기 중인 승인 요청과 `approvalId`가 맞지 않습니다");
	}
	return messages.map((message) => updateParts(message, (part) => responded(part, approvals)));
}

/** 파트가 바뀐 메시지만 새로 만든다. 그러면 이미 저장한 메시지는 다시 보내지 않아도 된다. */
function updateParts(message: UIMessage, change: (part: Part) => Part): UIMessage {
	const parts = message.parts.map(change);
	return parts.every((part, i) => part === message.parts[i]) ? message : { ...message, parts };
}

/** 대기 중인 도구 파트에 그 승인 결정을 반영한다. */
function responded(part: Part, approvals: readonly ToolApprovalDecision[]): Part {
	if (!isToolUIPart(part) || part.state !== "approval-requested") return part;
	const decision = approvals.find((candidate) => candidate.approvalId === part.approval.id);
	const approval = { ...part.approval, approved: decision?.approved === true, reason: decision?.reason };
	return { ...part, state: "approval-responded", approval };
}

/** 응답하지 않았거나 중단된 승인 요청을 확정하고 새 `user` 메시지를 붙인 메시지들. */
function continued(messages: UIMessage[], text: string): UIMessage[] {
	const settledMessages = messages.map((message) => updateParts(message, settled));
	return [...settledMessages, { id: randomUUID(), role: "user", parts: [{ type: "text", text }] }];
}

/** 응답하지 않은 승인 요청은 거절로, 결과 없이 중단된 승인 응답은 오류·거절로 확정한다. */
function settled(part: Part): Part {
	if (!isToolUIPart(part)) return part;
	if (part.state === "approval-requested") {
		return { ...part, state: "output-denied", approval: { ...part.approval, approved: false, reason: SUPERSEDED } };
	}
	if (part.state === "approval-responded") {
		return part.approval.approved
			? { ...part, state: "output-error", errorText: INTERRUPTED, approval: { ...part.approval, approved: true } }
			: { ...part, state: "output-denied", approval: { ...part.approval, approved: false } };
	}
	return part;
}
