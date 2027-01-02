import { randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { defineEffect, defineRead, defineWrite, MontiError, type Plugin } from "@monti-cms/core";
import type { UIMessage, UIMessageChunk } from "ai";
import { type QueryExecutorProvider, sql } from "kysely";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { type AiTest, countRows, mailPlugin, readAll, startAiTest, toolParts } from "../__test__/ai";
import { codeOf } from "../__test__/database";
import {
	anthropicText,
	deferred,
	type FakeReply,
	inOrder,
	openaiText,
	openaiToolCalls,
	streamReply,
} from "../__test__/fake-llm";
import { saveMessages } from "../db/conversations";
import { ai } from "./plugin";
import { startAi } from "./start";

/** 쓰기 작업 `notes.create`의 진입·종료 기록과 실제로 만든 메모 제목들. */
const log: string[] = [];
const created: string[] = [];
/** 외부 효과 작업 `notes.send`가 보낸 메모 ID들. */
const sent: string[] = [];
/** 쓰기 작업 `notes.publish`가 진입할 때 부르는 것. 테스트마다 바꿔 끼운다. */
let onPublish: () => Promise<void> = async () => undefined;
let onCreate: (title: string, db: QueryExecutorProvider) => Promise<void> = async () => undefined;

/** 읽기·쓰기·외부 효과 작업을 가진 `notes` 리소스. */
const notesPlugin: Plugin = {
	name: "notes-plugin",
	operations: {
		notes: {
			find: defineRead({
				input: z.object({}),
				run: async () => {
					throw new MontiError("NOT_FOUND", "찾는 메모가 없습니다");
				},
			}),
			create: defineWrite({
				input: z.object({ title: z.string() }),
				run: async ({ title }, { db }) => {
					log.push(`시작 ${title}`);
					await onCreate(title, db);
					await new Promise((resolve) => setTimeout(resolve, 20));
					log.push(`끝 ${title}`);
					created.push(title);
					return { title };
				},
			}),
			send: defineEffect({
				input: z.object({ id: z.string() }),
				run: async ({ id }) => {
					sent.push(id);
					return { sent: true };
				},
			}),
			publish: defineWrite({
				input: z.object({}),
				run: async () => {
					await onPublish();
					throw new Error("발행하지 못했습니다");
				},
			}),
		},
	},
};

let t: AiTest;

beforeEach(async () => {
	log.length = 0;
	created.length = 0;
	sent.length = 0;
	onPublish = async () => undefined;
	onCreate = async () => undefined;
	t = await startAiTest([ai({ exclude: ["trash.delete"] }), notesPlugin, mailPlugin], {
		locales: ["ko", "en"],
		collections: { posts: { fields: {} }, schema_posts: { fields: { obsolete: { type: "text" } } } },
	});
});

afterEach(async () => {
	vi.restoreAllMocks();
	await t.close();
});

/** 공급자 `500` 응답. 재시도가 기다리지 않도록 `retry-after-ms: 0`을 단다. */
function failure(message: string): FakeReply {
	return { status: 500, body: { error: { message } }, headers: { "retry-after-ms": "0" } };
}

/** 기본 재시도(최대 3번 시도)까지 모두 `500`으로 답하는 응답들. */
function failures(message: string): FakeReply[] {
	return [failure(message), failure(message), failure(message)];
}

/** 대화의 도구 파트 상태들. */
async function statesOf(conversationId: string): Promise<string[]> {
	return toolParts((await t.ai.conversations.get({ id: conversationId })).messages).map((part) => part.state);
}

/** 대역 서버가 한 턴에 `calls` 도구 호출들을 내보내 승인 대기 상태로 저장된 대화. */
async function pendingConversation(calls: { name: string; input: unknown }[]) {
	const conversation = await t.ai.conversations.create();
	const withIds = calls.map((call, index) => ({ id: `call_${index + 1}`, ...call }));
	t.fake.reply(inOrder([streamReply(openaiToolCalls(withIds))]));
	await readAll(await t.ai.run({ conversationId: conversation.id, message: "도구를 써줘" }));
	const detail = await t.ai.conversations.get({ id: conversation.id });
	const approvalIds = toolParts(detail.messages).map((part) => part.approval?.id ?? "");
	return { id: conversation.id, approvalIds, messages: detail.messages };
}

/** 메시지의 텍스트 파트들의 글. */
function textsOf(message: UIMessage | undefined): string[] {
	return (message?.parts ?? []).flatMap((part) => (part.type === "text" ? [part.text] : []));
}

it("AI-RUN-1 저장형 대화에서 read 도구를 즉시 실행해 답변을 스트리밍하고 대화를 저장·복원한다", async () => {
	await t.useDefault();
	const conversation = await t.ai.conversations.create();
	t.fake.reply(
		inOrder([
			streamReply(openaiToolCalls([{ id: "call_1", name: "config_get", input: {} }])),
			streamReply(openaiText("설정을 확인했어요")),
		]),
	);

	const chunks = await readAll(await t.ai.run({ conversationId: conversation.id, message: "글 목록 보여줘" }));
	const detail = await t.ai.conversations.get({ id: conversation.id });

	const sensitive = t.monti
		.spec()
		.filter((operation) => operation.sensitive === true)
		.map((operation) => operation.name.replace(".", "_"));
	const toolNames = Object(t.fake.requests[0]?.body).tools.map((tool: { name: string }) => tool.name);
	// AI-RUN-1.1
	expect(toolNames.filter((name: string) => name === "trash_delete" || sensitive.includes(name))).toEqual([]);
	// AI-RUN-1.2
	expect(
		chunks.filter((chunk) => chunk.type === "tool-output-available" || chunk.type === "text-delta").map((c) => c.type),
	).toEqual(["tool-output-available", "text-delta"]);
	// AI-RUN-1.3
	expect(detail.messages).toMatchObject([
		{ role: "user", parts: [{ type: "text", text: "글 목록 보여줘" }] },
		{
			role: "assistant",
			parts: expect.arrayContaining([
				expect.objectContaining({ type: "tool-config_get", state: "output-available" }),
				expect.objectContaining({ type: "text", text: "설정을 확인했어요" }),
			]),
		},
	]);
});

it("AI-RUN-2 write·effect 도구는 즉시 실행하지 않고 승인 요청으로 일시정지해 저장한다", async () => {
	await t.useDefault();
	const conversation = await t.ai.conversations.create();
	const calls = [
		{ id: "call_1", name: "notes_create", input: { title: "새 메모" } },
		{ id: "call_2", name: "notes_send", input: { id: "메모-1" } },
	];
	t.fake.reply(inOrder([streamReply(openaiToolCalls(calls))]));

	const chunks = await readAll(await t.ai.run({ conversationId: conversation.id, message: "글 만들고 알림 보내줘" }));

	// AI-RUN-2.1
	expect(chunks.filter((chunk) => chunk.type === "tool-approval-request").map((chunk) => chunk.toolCallId)).toEqual([
		"call_1",
		"call_2",
	]);
	// AI-RUN-2.2
	expect({ created, sent }).toEqual({ created: [], sent: [] });
	// AI-RUN-2.3
	expect(await statesOf(conversation.id)).toEqual(["approval-requested", "approval-requested"]);
});

it("AI-RUN-3 승인을 보내면 도구를 순서대로 실행해 대화를 이어가고 같은 메시지 행을 갱신한다", async () => {
	await t.useDefault();
	const pending = await pendingConversation([
		{ name: "notes_create", input: { title: "첫 메모" } },
		{ name: "notes_create", input: { title: "둘째 메모" } },
	]);
	const rowsBefore = await countRows(t.db, "ai.messages");
	t.fake.reply(inOrder([streamReply(openaiText("둘 다 만들었어요"))]));

	const approvals = pending.approvalIds.map((approvalId) => ({ approvalId, approved: true }));
	await readAll(await t.ai.run({ conversationId: pending.id, approvals }));
	const after = (await t.ai.conversations.get({ id: pending.id })).messages;

	// AI-RUN-3.1
	expect({ log, created }).toEqual({
		log: ["시작 첫 메모", "끝 첫 메모", "시작 둘째 메모", "끝 둘째 메모"],
		created: ["첫 메모", "둘째 메모"],
	});
	// AI-RUN-3.2
	expect({
		ids: after.map((message) => message.id),
		rows: await countRows(t.db, "ai.messages"),
		states: toolParts(after).map((part) => part.state),
		texts: textsOf(after[1]),
	}).toEqual({
		ids: pending.messages.map((message) => message.id),
		rows: rowsBefore,
		states: ["output-available", "output-available"],
		texts: ["둘 다 만들었어요"],
	});
});

/** UPSERT가 실제로 UPDATE를 생략했더라도 요청받은 행 ID를 기록한다. 테스트 DB 전용 트리거다. */
async function recordMessageWrites() {
	await sql`create table message_write_audit (message_id uuid not null)`.execute(t.db);
	await sql`create function record_message_write() returns trigger language plpgsql as $$
		begin
			insert into message_write_audit (message_id) values (new.id);
			return new;
		end
	$$`.execute(t.db);
	await sql`create trigger record_message_write before insert or update on ai.messages
		for each row execute function record_message_write()`.execute(t.db);
	return {
		async ids() {
			const { rows } = await sql<{
				id: string;
			}>`select distinct message_id as id from message_write_audit order by id`.execute(t.db);
			return rows.map(({ id }) => id);
		},
		async clear() {
			await sql`truncate table message_write_audit`.execute(t.db);
		},
	};
}

it("AI-RUN-23 저장형 대화에서 새 메시지와 내용이 바뀐 메시지만 저장한다", async () => {
	await t.useDefault();
	const conversation = await t.ai.conversations.create();
	const history: UIMessage[] = Array.from({ length: 20 }, (_, index) => ({
		id: randomUUID(),
		role: index % 2 === 0 ? "user" : "assistant",
		parts: [{ type: "text", text: `과거 메시지 ${index + 1}` }],
	}));
	await t.db
		.insertInto("ai.messages")
		.values(
			history.map((message, position) => ({
				id: message.id,
				conversation_id: conversation.id,
				position,
				role: message.role as "user" | "assistant",
				parts: JSON.stringify(message.parts),
			})),
		)
		.execute();
	const audit = await recordMessageWrites();
	t.fake.reply(
		inOrder([streamReply(openaiToolCalls([{ id: "call_1", name: "notes_create", input: { title: "새 메모" } }]))]),
	);
	await readAll(await t.ai.run({ conversationId: conversation.id, message: "메모를 만들어 줘" }));
	const pending = (await t.ai.conversations.get({ id: conversation.id })).messages;
	const appendTargets = await audit.ids();
	// AI-RUN-23.1
	expect(pending).toEqual([
		...history,
		{ id: expect.any(String), role: "user", parts: [{ type: "text", text: "메모를 만들어 줘" }] },
		expect.objectContaining({
			id: expect.any(String),
			role: "assistant",
			parts: expect.arrayContaining([
				expect.objectContaining({ type: "tool-notes_create", state: "approval-requested" }),
			]),
		}),
	]);
	// AI-RUN-23.2
	expect(appendTargets).toEqual(
		pending
			.slice(history.length)
			.map((message) => message.id)
			.sort(),
	);

	await audit.clear();
	const approvalId = toolParts(pending).find((part) => part.state === "approval-requested")?.approval?.id ?? "";
	t.fake.reply(inOrder([streamReply(openaiText("메모를 만들었어요"))]));
	await readAll(await t.ai.run({ conversationId: conversation.id, approvals: [{ approvalId, approved: true }] }));
	const after = (await t.ai.conversations.get({ id: conversation.id })).messages;
	const afterAssistant = after.at(-1);
	// AI-RUN-23.3
	expect({
		ids: after.map((message) => message.id),
		prior: after.slice(0, -1),
		states: toolParts(after).map((part) => part.state),
		texts: textsOf(afterAssistant),
	}).toEqual({
		ids: pending.map((message) => message.id),
		prior: pending.slice(0, -1),
		states: ["output-available"],
		texts: ["메모를 만들었어요"],
	});
	// AI-RUN-23.4
	expect(await audit.ids()).toEqual([pending.at(-1)?.id]);
});

it("AI-RUN-4 거절을 보내면 도구를 실행하지 않고 거절 상태로 대화를 이어간다", async () => {
	await t.useDefault();
	const pending = await pendingConversation([{ name: "notes_create", input: { title: "새 메모" } }]);
	t.fake.reply(inOrder([streamReply(openaiText("만들지 않았어요"))]));

	const approvals = [{ approvalId: pending.approvalIds[0], approved: false, reason: "취소" }];
	await readAll(await t.ai.run({ conversationId: pending.id, approvals }));
	const after = (await t.ai.conversations.get({ id: pending.id })).messages;

	// AI-RUN-4.1
	expect(created).toEqual([]);
	// AI-RUN-4.2
	expect({ states: toolParts(after).map((part) => part.state), texts: textsOf(after[1]) }).toEqual({
		states: ["output-denied"],
		texts: ["만들지 않았어요"],
	});
});

it("AI-RUN-5 대기 중이거나 중단된 승인 요청이 남은 대화에 새 메시지를 보내면 이전 요청을 마무리한 뒤 이어서 실행한다", async () => {
	await t.useDefault();
	const waiting = await pendingConversation([{ name: "notes_create", input: { title: "대기 메모" } }]);
	const stopped = await pendingConversation([{ name: "notes_create", input: { title: "중단 메모" } }]);
	const assistant = stopped.messages[1];
	const parts = assistant.parts.map((part) =>
		part.type === "tool-notes_create"
			? { ...part, state: "approval-responded", approval: { ...Object(part).approval, approved: true } }
			: part,
	);
	await t.db
		.updateTable("ai.messages")
		.set({ parts: JSON.stringify(parts) })
		.where("id", "=", assistant.id)
		.execute();
	t.fake.reply(inOrder([streamReply(openaiText("대기 답")), streamReply(openaiText("중단 답"))]));

	for (const conversation of [waiting, stopped]) {
		await readAll(await t.ai.run({ conversationId: conversation.id, message: "그냥 다른 질문할게" }));
	}
	const summaries = [];
	for (const conversation of [waiting, stopped]) {
		const messages = (await t.ai.conversations.get({ id: conversation.id })).messages;
		summaries.push({ roles: messages.map((message) => message.role), states: await statesOf(conversation.id) });
	}

	// AI-RUN-5.1
	expect(created).toEqual([]);
	const roles = ["user", "assistant", "user", "assistant"];
	// AI-RUN-5.2
	expect(summaries).toEqual([
		{ roles, states: ["output-denied"] },
		{ roles, states: ["output-error"] },
	]);
});

it("AI-RUN-6 호출 시 keyId와 model을 함께 넘기면 기본 설정을 바꾸지 않고 그 모델로 실행한다", async () => {
	const openaiKey = await t.useDefault("gpt-4o");
	const anthropicKey = await t.createKey("anthropic", "sk-anthropic-run");
	const conversation = await t.ai.conversations.create();
	t.fake.reply(inOrder([streamReply(anthropicText("안녕하세요"))]));

	const input = { conversationId: conversation.id, message: "안녕", keyId: anthropicKey, model: "claude-sonnet-4-5" };
	await readAll(await t.ai.run(input));

	const request = t.fake.requests[0];
	// AI-RUN-6.1
	expect({
		url: request?.url,
		key: request?.headers.get("x-api-key"),
		model: Object(request?.body).model,
	}).toEqual({ url: "https://api.anthropic.com/v1/messages", key: "sk-anthropic-run", model: "claude-sonnet-4-5" });
	// AI-RUN-6.2
	expect(await t.ai.settings.get()).toEqual({ keyId: openaiKey, model: "gpt-4o" });
});

it("AI-RUN-7 conversationId 없이 messages만 넘기면 DB 저장과 서버 CMS 도구 없이 스트리밍한다", async () => {
	await t.useDefault();
	t.fake.reply(inOrder([streamReply(openaiText("반가워요"))]));
	const messages: UIMessage[] = [{ id: "버블-1", role: "user", parts: [{ type: "text", text: "안녕" }] }];

	const chunks = await readAll(await t.ai.run({ messages }));

	// AI-RUN-7.1
	expect(chunks.flatMap((chunk) => (chunk.type === "text-delta" ? [chunk.delta] : []))).toEqual(["반가워요"]);
	// AI-RUN-7.2
	expect(t.fake.requests.map((request) => Object.hasOwn(Object(request.body), "tools"))).toEqual([false]);
	// AI-RUN-7.3
	expect([await countRows(t.db, "ai.conversations"), await countRows(t.db, "ai.messages")]).toEqual([0, 0]);
});

it("AI-RUN-8 존재하지 않거나 형식이 잘못된 대화 ID로는 실행할 수 없다", async () => {
	await t.useDefault();

	const codes = [
		await codeOf(t.ai.run({ conversationId: randomUUID(), message: "안녕" })),
		await codeOf(t.ai.run({ conversationId: "uuid-아님", message: "안녕" })),
	];

	// AI-RUN-8.1
	expect(codes).toEqual(["NOT_FOUND", "NOT_FOUND"]);
});

it("AI-RUN-9 기본 키·모델이 비어 있으면 실행을 거절한다", async () => {
	const conversation = await t.ai.conversations.create();

	const withoutKey = await codeOf(t.ai.run({ conversationId: conversation.id, message: "안녕" }));
	await t.ai.settings.update({ keyId: await t.createKey("openai") });
	const withoutModel = await codeOf(t.ai.run({ conversationId: conversation.id, message: "안녕" }));

	// AI-RUN-9.1
	expect([withoutKey, withoutModel]).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
});

it("AI-RUN-10 호출 시 keyId·model을 하나만 넘기거나 잘못된 키를 지정하면 거절한다", async () => {
	const keyId = await t.useDefault();
	const mailKey = await t.createKey("mail");
	const conversationId = (await t.ai.conversations.create()).id;

	const keyOnly = await codeOf(t.ai.run({ conversationId, message: "안녕", keyId }));
	const modelOnly = await codeOf(t.ai.run({ conversationId, message: "안녕", model: "gpt-4o" }));
	const nonAi = await codeOf(t.ai.run({ conversationId, message: "안녕", keyId: mailKey, model: "gpt-4o" }));
	const missing = await codeOf(t.ai.run({ conversationId, message: "안녕", keyId: randomUUID(), model: "gpt-4o" }));

	// AI-RUN-10.1
	expect([keyOnly, modelOnly, nonAi]).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// AI-RUN-10.2
	expect(missing).toBe("NOT_FOUND");
});

it("AI-RUN-11 없는·중복·누락된 approvalId나 빈 approvals로는 승인을 처리할 수 없다", async () => {
	await t.useDefault();
	const pending = await pendingConversation([
		{ name: "notes_create", input: { title: "첫 메모" } },
		{ name: "notes_create", input: { title: "둘째 메모" } },
	]);
	const idle = await t.ai.conversations.create();
	const [first, second] = pending.approvalIds.map((approvalId) => ({ approvalId, approved: true }));

	const codes = [
		await codeOf(
			t.ai.run({ conversationId: pending.id, approvals: [first, { approvalId: "없는-승인", approved: true }] }),
		),
		await codeOf(t.ai.run({ conversationId: pending.id, approvals: [first, first] })),
		await codeOf(t.ai.run({ conversationId: pending.id, approvals: [second] })),
		await codeOf(t.ai.run({ conversationId: pending.id, approvals: [] })),
		await codeOf(t.ai.run({ conversationId: idle.id, approvals: [] })),
	];

	// AI-RUN-11.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// AI-RUN-11.2
	expect({ created, states: await statesOf(pending.id) }).toEqual({
		created: [],
		states: ["approval-requested", "approval-requested"],
	});
});

it("AI-RUN-12 한 번 승인한 도구는 실행 전에 승인 상태가 저장되어 다시 실행할 수 없다", async () => {
	await t.useDefault();
	const pending = await pendingConversation([{ name: "notes_publish", input: {} }]);
	const [approvalId] = pending.approvalIds;
	const seen: string[] = [];
	onPublish = async () => {
		const row = await t.db
			.selectFrom("ai.messages")
			.select("parts")
			.where("id", "=", pending.messages[1].id)
			.executeTakeFirstOrThrow();
		seen.push(toolParts([{ id: "", role: "assistant", parts: row.parts as UIMessage["parts"] }])[0].state);
	};
	t.fake.reply(inOrder([streamReply(openaiText("발행하지 못했어요"))]));

	await readAll(await t.ai.run({ conversationId: pending.id, approvals: [{ approvalId, approved: true }] }));
	const again = await codeOf(t.ai.run({ conversationId: pending.id, approvals: [{ approvalId, approved: true }] }));

	// AI-RUN-12.1
	expect(seen[0]).toBe("approval-responded");
	// AI-RUN-12.2
	expect(again).toBe("CONFLICT");
	// AI-RUN-12.3
	expect(seen.length).toBe(1);
});

type Reader = ReadableStreamDefaultReader<UIMessageChunk>;

/** 대화를 `run`해 스트림의 첫 텍스트 청크까지 읽는다. 거절되면 그 오류 코드를, 열리면 읽개를 돌려준다. */
async function opened(input: Parameters<AiTest["ai"]["run"]>[0]): Promise<{ code: string | null; reader?: Reader }> {
	try {
		const reader = (await t.ai.run(input)).getReader();
		let next = await reader.read();
		while (!next.done && next.value.type !== "text-delta") next = await reader.read();
		return { code: null, reader };
	} catch (error) {
		return { code: Object(error).code };
	}
}

/** `reader`를 끝까지 읽는다. */
async function drain(reader?: Reader): Promise<void> {
	while (reader !== undefined && !(await reader.read()).done);
}

/** 대역 서버가 끊긴 응답을 `count`개 볼 때까지 기다린다. */
async function interruptedAtLeast(count: number): Promise<number> {
	await vi.waitFor(() => {
		if (t.fake.interrupted < count) throw new Error("아직 끊기지 않았습니다");
	});
	return t.fake.interrupted;
}

it("AI-RUN-13 실행 중인 대화는 동시에 실행하거나 삭제할 수 없고, 완료·오류·취소 뒤에는 잠금이 풀린다", async () => {
	await t.useDefault();
	const conversationId = (await t.ai.conversations.create()).id;
	const events = openaiText("부분 답");
	const held = deferred<unknown[]>();
	const never = new Promise<unknown[]>(() => undefined);
	t.fake.reply(
		inOrder([
			streamReply(events.slice(0, 3), held.promise),
			...failures("공급자 오류"),
			streamReply(events.slice(0, 3), never),
			streamReply(events.slice(0, 3), never),
		]),
	);

	const first = await opened({ conversationId, message: "첫 질문" });
	const whileRunning = [
		await codeOf(t.ai.run({ conversationId, message: "둘째 질문" })),
		await codeOf(t.ai.conversations.delete({ id: conversationId })),
	];
	held.resolve(events.slice(3));
	await drain(first.reader);
	const afterEnd = await codeOf(t.ai.run({ conversationId, message: "오류 날 질문" }).then(readAll));
	const controller = new AbortController();
	const afterError = await opened({ conversationId, message: "멈출 질문", signal: controller.signal });
	controller.abort();
	await drain(afterError.reader);
	const afterAbort = await opened({ conversationId, message: "취소할 질문" });
	await afterAbort.reader?.cancel();
	const afterCancel = await codeOf(t.ai.conversations.delete({ id: conversationId }));

	// AI-RUN-13.1
	expect(whileRunning).toEqual(["CONFLICT", "CONFLICT"]);
	// AI-RUN-13.2
	expect({
		afterEnd,
		afterError: afterError.code,
		afterAbort: afterAbort.code,
		afterCancel,
		interrupted: await interruptedAtLeast(2),
	}).toEqual({ afterEnd: null, afterError: null, afterAbort: null, afterCancel: null, interrupted: 2 });
});

/** 사본 결과를 저장하기 전에 실제 쓰기 트랜잭션이 종료했는지 별도 연결로 확인한다. */
async function waitForStoppedNote(title: string, fails: boolean) {
	if (fails) {
		// 같은 키의 삽입은 첫 트랜잭션이 롤백하기 전까지 기다린다. 시험 삽입도 되돌린다.
		const probe = await t.db.startTransaction().execute();
		try {
			await sql`insert into stopped_notes (title) values (${title})`.execute(probe);
		} finally {
			await probe.rollback().execute();
		}
	} else {
		await vi.waitFor(async () => {
			const { rows } = await sql<{
				found: boolean;
			}>`select exists (select 1 from stopped_notes where title = ${title}) as found`.execute(t.db);
			if (!rows[0].found) throw new Error("아직 쓰기가 커밋되지 않았다");
		});
	}
}

/** 승인 후 중단된 실제 쓰기의 실행·결과 저장 경계를 각각 보류한다. */
async function stoppedApproval(mode: "signal" | "cancel", fails: boolean) {
	const first = `${mode}-${fails}-first`;
	const second = `${mode}-${fails}-second`;
	const entered = deferred<void>();
	const released = deferred<void>();
	const ended = deferred<void>();
	onCreate = async (title, db) => {
		await sql`insert into stopped_notes (title) values (${title})`.execute(db);
		if (title !== first) return;
		entered.resolve();
		await released.promise;
		ended.resolve();
		if (fails) throw new MontiError("BAD_REQUEST", "메모 저장 실패");
	};
	const pending = await pendingConversation([
		{ name: "notes_create", input: { title: first } },
		{ name: "notes_create", input: { title: second } },
	]);
	const requests = t.fake.requests.length;
	const controller = new AbortController();
	const reader = (
		await t.ai.run({
			conversationId: pending.id,
			approvals: pending.approvalIds.map((approvalId) => ({ approvalId, approved: true })),
			signal: controller.signal,
		})
	).getReader();
	let closed = false;
	const reading = drain(reader).then(
		() => {
			closed = true;
		},
		() => {
			closed = true;
		},
	);
	await entered.promise;
	let cancelled: Promise<void> | undefined;
	if (mode === "signal") controller.abort();
	else cancelled = reader.cancel().catch(() => undefined);
	const stoppedBeforeEnd = await vi
		.waitFor(() => {
			if (!closed) throw new Error("아직 읽기가 종료되지 않았다");
		})
		.then(
			() => true,
			() => false,
		);
	const tryRun = () =>
		codeOf(t.ai.run({ conversationId: pending.id, message: "아직 실행 중인가요" }).then((stream) => stream.cancel()));
	const tryDelete = () => codeOf(t.ai.conversations.delete({ id: pending.id }));
	// 잘못 잠금을 푼 구현의 삭제 시도가 이후 검증에 쓸 대화를 지우지 않도록 새 실행의 결과를 먼저 본다.
	const runHeld = await tryRun();
	const deleteHeld = runHeld === "CONFLICT" ? await tryDelete() : null;
	let runSaving: string | null = null;
	let deleteSaving: string | null = null;
	if (runHeld === "CONFLICT" && deleteHeld === "CONFLICT") {
		const lock = await t.db.startTransaction().execute();
		try {
			await lock
				.selectFrom("ai.messages")
				.select("id")
				.where("id", "=", pending.messages.at(-1)?.id ?? "")
				.forUpdate()
				.execute();
			released.resolve();
			await ended.promise;
			await waitForStoppedNote(first, fails);
			runSaving = await tryRun();
			deleteSaving = runSaving === "CONFLICT" ? await tryDelete() : null;
		} finally {
			await lock.rollback().execute();
		}
	} else {
		released.resolve();
		await ended.promise;
	}
	await cancelled;
	await reading;
	let resultBeforeNext: UIMessage["parts"][number] | undefined;
	if (runSaving === "CONFLICT" && deleteSaving === "CONFLICT") {
		await vi.waitFor(async () => {
			const messages = (await t.ai.conversations.get({ id: pending.id })).messages;
			resultBeforeNext = messages.at(-1)?.parts.find((part) => part.type === "tool-notes_create");
			if (!resultBeforeNext || !("state" in resultBeforeNext) || resultBeforeNext.state === "approval-responded")
				throw new Error("도구 결과가 아직 저장되지 않았다");
		});
	}
	const persisted = (
		await sql<{
			title: string;
		}>`select title from stopped_notes where title in (${first}, ${second}) order by title`.execute(t.db)
	).rows;
	const started = log.filter((line) => line === `시작 ${first}` || line === `시작 ${second}`);
	const requestsAfterStop = t.fake.requests.length;
	t.fake.reply(inOrder([streamReply(openaiText("새 답변"))]));
	let next: string | null = null;
	await vi.waitFor(async () => {
		next = await codeOf(t.ai.run({ conversationId: pending.id, message: "다음 질문" }).then(readAll));
		if (next === "CONFLICT") throw new Error("아직 대화 잠금이 풀리지 않았다");
	});
	const after = (await t.ai.conversations.get({ id: pending.id })).messages;
	const previousParts = after.find((message) => message.id === pending.messages.at(-1)?.id)?.parts ?? [];
	return {
		stopped: { closed: stoppedBeforeEnd, extraRequests: requestsAfterStop - requests, started },
		conflicts: [runHeld, deleteHeld, runSaving, deleteSaving],
		outcome: { persisted, resultBeforeNext },
		resumed: {
			next,
			first: previousParts.find((part) => part.type === "tool-notes_create"),
			states: toolParts(after).map((part) => part.state),
			started: log.filter((line) => line === `시작 ${first}` || line === `시작 ${second}`),
			texts: textsOf(after.at(-1)),
		},
		first,
		fails,
	};
}

it("AI-RUN-24 실행이 시작된 승인 도구는 응답을 중단해도 실제 결과를 저장한 뒤 대화 잠금을 푼다", async () => {
	await t.useDefault();
	await sql`create table stopped_notes (title text primary key)`.execute(t.db);
	const cases = [];
	for (const mode of ["signal", "cancel"] as const) {
		for (const fails of [false, true]) cases.push(await stoppedApproval(mode, fails));
	}
	// AI-RUN-24.1
	expect(cases.map(({ stopped }) => stopped)).toEqual(
		cases.map(({ first }) => ({
			closed: true,
			extraRequests: 0,
			started: [`시작 ${first}`],
		})),
	);
	// AI-RUN-24.2
	expect(cases.map(({ conflicts }) => conflicts)).toEqual(cases.map(() => Array(4).fill("CONFLICT")));
	// AI-RUN-24.3
	expect(cases.map(({ outcome }) => outcome)).toEqual(
		cases.map(({ first, fails }) => ({
			persisted: fails ? [] : [{ title: first }],
			resultBeforeNext: expect.objectContaining(
				fails
					? { state: "output-error", errorText: "메모 저장 실패" }
					: { state: "output-available", output: { title: first } },
			),
		})),
	);
	// AI-RUN-24.4
	expect(cases.map(({ resumed }) => resumed)).toEqual(
		cases.map(({ outcome, first, fails }) => ({
			next: null,
			first: outcome.resultBeforeNext,
			states: [fails ? "output-error" : "output-available", "output-error"],
			started: [`시작 ${first}`],
			texts: ["새 답변"],
		})),
	);
}, 90000);

it("AI-RUN-14 스트림 오류 시 MontiError 메시지만 전달하고 내부·공급자 오류와 키 원문은 가린다", async () => {
	await t.useDefault();
	const conversationId = (await t.ai.conversations.create()).id;
	const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
	t.fake.reply(
		inOrder([
			...failures("잘못된 키 sk-openai-secret 공급자 원본 본문"),
			streamReply(openaiToolCalls([{ id: "call_1", name: "notes_find", input: {} }])),
			streamReply(openaiText("메모가 없네요")),
		]),
	);

	const failed = await readAll(await t.ai.run({ conversationId, message: "실행" }));
	const withTool = await readAll(await t.ai.run({ conversationId, message: "실행" }));

	const errorTexts = failed.flatMap((chunk) => (chunk.type === "error" ? [chunk.errorText] : []));
	const printed = consoleError.mock.calls.map((args) => inspect(args, { depth: null }));
	const leaked = [...errorTexts, ...printed].filter(
		(text) => text.includes("sk-openai-secret") || text.includes("공급자 원본 본문"),
	);
	// AI-RUN-14.1
	expect({ errors: errorTexts.length, leaked }).toEqual({ errors: 1, leaked: [] });
	// AI-RUN-14.2
	expect(withTool.flatMap((chunk) => (chunk.type === "tool-output-error" ? [chunk.errorText] : []))).toEqual([
		"찾는 메모가 없습니다",
	]);
});

/** 작업본·발행본을 실제로 읽어 비교할 언어와 두 버전을 정한다. */
async function publicationReview(id: string, locale: string) {
	const draft = await t.monti.entries.get({ id, locale, draft: true });
	return { id, locale, expected_version: draft.version, expected_published_version: draft.published_version };
}

/** 같은 글의 원문과 번역 작업본·발행본을 모두 읽는다. */
async function publicationCopies(id: string) {
	return Promise.all(
		["ko", "en"].flatMap((locale) => [true, false].map((draft) => t.monti.entries.get({ id, locale, draft }))),
	);
}

/** 영문 번역도 실제 발행한 글을 만든다. */
async function publishedTranslation(collection = "posts") {
	const entry = await t.monti.entries.create({ collection, locale: "ko", slug: randomUUID() });
	const { id } = entry;
	await t.monti.entries.publish({
		id,
		locale: "ko",
		expected_version: entry.version,
		expected_published_version: entry.published_version,
	});
	const translation = await t.monti.entries.addLocale({ id, locale: "en" });
	await t.monti.entries.publish({
		id,
		locale: "en",
		expected_version: translation.version,
		expected_published_version: translation.published_version,
		published_at: "2026-01-01T00:00:00.000Z",
	});
	return id;
}

/** 실제 Core 작업 호출을 관찰한다. 도구를 새로 조립하기 전에 실제 호출 함수를 감싼다. */
async function watchPublications() {
	const publish = vi.spyOn(t.monti.entries, "publish");
	const unpublish = vi.spyOn(t.monti.entries, "unpublish");
	t.ai = await startAi({ db: t.db, monti: t.monti });
	return { publish, unpublish };
}

it("AI-RUN-21 발행이나 취소를 승인하기 전에 글이 바뀌면 이전 승인 요청으로 실행할 수 없다", async () => {
	await t.useDefault();
	const draftId = await publishedTranslation();
	const publishedId = await publishedTranslation();
	const schemaId = await publishedTranslation("schema_posts");
	const draftReview = await publicationReview(draftId, "en");
	const publishedReview = await publicationReview(publishedId, "en");
	const actions = ["publish", "unpublish"] as const;
	const schemaReview = await publicationReview(schemaId, "en");
	const reviews = [draftReview, publishedReview, schemaReview];
	const pending = await pendingConversation(
		actions.flatMap((action) => reviews.map((input) => ({ name: `entries_${action}`, input }))),
	);
	await t.monti.entries.update({
		id: draftId,
		locale: "en",
		slug: randomUUID(),
		expected_version: draftReview.expected_version,
	});
	await t.monti.entries.publish({ ...publishedReview, published_at: "2026-02-01T00:00:00.000Z" });
	const beforeSchema = await publicationCopies(schemaId);
	// 코어와 같은 개발 시작 동기화 경로로 대상 필드를 제거하고 새 엔진에서 저장 승인 요청을 재개한다.
	t.monti = await t.reopen({
		locales: ["ko", "en"],
		collections: { posts: { fields: {} }, schema_posts: { fields: {} } },
	});
	const spies = await watchPublications();
	const copies = () => Promise.all([draftId, publishedId, schemaId].map(publicationCopies));
	const before = await copies();
	t.fake.reply(inOrder([streamReply(openaiText("검토한 뒤 글이 바뀌었어요"))]));
	const chunks = await readAll(
		await t.ai.run({
			conversationId: pending.id,
			approvals: pending.approvalIds.map((approvalId) => ({ approvalId, approved: true })),
		}),
	);
	// AI-RUN-21.1
	expect(actions.map((action) => spies[action].mock.calls)).toEqual(
		actions.map(() => reviews.map((review) => [review])),
	);
	// AI-RUN-21.2
	expect({
		codes: await Promise.all(
			actions.flatMap((action) => spies[action].mock.results.map((result) => codeOf(result.value))),
		),
		errors: chunks.flatMap((chunk) => (chunk.type === "tool-output-error" ? [chunk.errorText] : [])),
	}).toEqual({
		codes: Array(actions.length * reviews.length).fill("CONFLICT"),
		errors: actions.flatMap(() => [
			"읽어 둔 뒤 다른 수정이 먼저 저장되었다",
			"검토한 뒤 발행본이 바뀌었다",
			"읽어 둔 뒤 다른 수정이 먼저 저장되었다",
		]),
	});
	// AI-RUN-21.3
	expect(await statesOf(pending.id)).toEqual(Array(actions.length * reviews.length).fill("output-error"));
	// AI-RUN-21.4
	expect({
		copies: await copies(),
		schemaDates: before[2]?.map(({ updated_at, published_at, published_updated_at }) => ({
			updated_at,
			published_at,
			published_updated_at,
		})),
	}).toEqual({
		copies: before,
		schemaDates: beforeSchema.map(({ updated_at, published_at, published_updated_at }) => ({
			updated_at,
			published_at,
			published_updated_at,
		})),
	});
	// AI-RUN-21.5
	expect(spies.publish.mock.calls.length + spies.unpublish.mock.calls.length).toBe(actions.length * reviews.length);
});

it("AI-RUN-22 예전 방식으로 저장된 승인 요청에 확인한 글 버전이 없으면 승인해도 실행하지 않는다", async () => {
	await t.useDefault();
	const spies = await watchPublications();
	const id = await publishedTranslation();
	const review = await publicationReview(id, "en");
	const actions = ["publish", "unpublish"] as const;
	const missing = ["locale", "expected_version", "expected_published_version"] as const;
	const draft = await t.monti.entries.get({ id, locale: "en", draft: true });
	const live = await t.monti.entries.get({ id, locale: "en" });
	if (live.published_at === null) throw new Error("발행본이 없다");
	const dates = {
		expected_updated_at: draft.updated_at.toISOString(),
		expected_published: { updated_at: live.updated_at.toISOString(), published_at: live.published_at.toISOString() },
	};
	// 새 필수 입력 누락, 구 날짜 기반 입력만, 그리고 구·신 키 동봉을 모두 저장한다.
	const legacy = [
		...missing.map((key) => {
			const input: Partial<typeof review> = { ...review };
			delete input[key];
			return input;
		}),
		{ id, locale: "en", ...dates },
		{ ...review, ...dates },
	];
	const conversation = await t.ai.conversations.create();
	const parts = actions.flatMap((action) =>
		legacy.map((input) => ({
			type: `tool-entries_${action}` as const,
			toolCallId: randomUUID(),
			state: "approval-requested" as const,
			approval: { id: randomUUID() },
			input,
		})),
	);
	await saveMessages(t.db, conversation.id, [
		{ position: 0, message: { id: randomUUID(), role: "user", parts: [{ type: "text", text: "글을 발행해 줘" }] } },
		{ position: 1, message: { id: randomUUID(), role: "assistant", parts } },
	]);
	const before = await publicationCopies(id);
	spies.publish.mockClear();
	spies.unpublish.mockClear();
	t.fake.reply(inOrder([streamReply(openaiText("다시 글을 확인해야 해요"))]));
	const chunks = await readAll(
		await t.ai.run({
			conversationId: conversation.id,
			approvals: parts.map((part) => ({ approvalId: part.approval.id, approved: true })),
		}),
	);
	// AI-RUN-22.1
	expect({
		codes: await Promise.all(
			actions.flatMap((action) => spies[action].mock.results.map((result) => codeOf(result.value))),
		),
		errors: chunks.flatMap((chunk) => (chunk.type === "tool-output-error" ? [chunk.errorText] : [])),
	}).toEqual({
		codes: Array(parts.length).fill("BAD_REQUEST"),
		errors: actions.flatMap(() => [
			...missing.map((key) => expect.stringContaining(key)),
			expect.stringMatching(/\S/),
			expect.stringMatching(/\S/),
		]),
	});
	// AI-RUN-22.2
	expect(await statesOf(conversation.id)).toEqual(Array(parts.length).fill("output-error"));
	// AI-RUN-22.3
	expect(await publicationCopies(id)).toEqual(before);
	// AI-RUN-22.4
	expect(actions.map((action) => spies[action].mock.calls)).toEqual(actions.map(() => legacy.map((input) => [input])));
	// AI-RUN-22.5
	expect(spies.publish.mock.calls.length + spies.unpublish.mock.calls.length).toBe(parts.length);
});

it("AI-RUN-25 기본 모델의 연결 대상이 바뀌면 실행 전에 다시 모델을 선택하게 한다", async () => {
	const keyId = await t.useDefault();
	const conversation = await t.ai.conversations.create();
	await t.monti.keys.update({ id: keyId, name: "다른 공급자", service: "anthropic", secret: "new-target-key" });
	t.fake.reply(() => streamReply(anthropicText("이전 모델로 실행하면 안 된다")));
	const inputs = [
		{ conversationId: conversation.id, message: "안녕" },
		{ messages: [{ id: "user", role: "user", parts: [{ type: "text", text: "안녕" }] }] as UIMessage[] },
	];
	const codes = [];
	for (const input of inputs) codes.push(await codeOf(t.ai.run(input).then(readAll)));
	const compatible = await t.monti.keys.create({
		service: "openai-compatible",
		name: "호환",
		secret: "old-key",
		base_url: "https://8.8.8.8/v1",
	});
	await t.ai.settings.update({ keyId: compatible.id, model: "old-model" });
	await t.monti.keys.update({ id: compatible.id, name: "새 주소", base_url: "https://1.1.1.1/v1", secret: "new-key" });
	// 회귀하더라도 실제 외부 호환 서버로 요청하지 않도록 키를 읽으려는 지점에서 시험을 중단한다.
	const withStoredKey = vi.fn(async () => {
		throw new Error("invalid default reached key lookup");
	});
	const guarded = await startAi({ db: t.db, monti: { ...t.monti, withStoredKey } });
	for (const input of inputs) codes.push(await codeOf(guarded.run(input).then(readAll)));
	// AI-RUN-25.1
	expect(codes).toEqual(Array(4).fill("BAD_REQUEST"));
	// AI-RUN-25.2
	expect([t.fake.requests.length, withStoredKey.mock.calls.length, await countRows(t.db, "ai.messages")]).toEqual([
		0, 0, 0,
	]);
});
