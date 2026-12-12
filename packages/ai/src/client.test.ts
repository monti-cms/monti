import { defineWrite, type Plugin } from "@monti-cms/core";
import { DefaultChatTransport, type UIMessage } from "ai";
import { afterEach, beforeEach, expect, it } from "vitest";
import { z } from "zod";
import { type AiTest, readAll, startAiTest, toolParts } from "./__test__/ai";
import { inOrder, modelListBody, openaiReply, openaiText, openaiToolCalls, streamReply } from "./__test__/fake-llm";
import { AiClientError, type AiFetch, createAiClient } from "./client";
import { createAiHttpHandler } from "./http";
import { ai } from "./run/plugin";

const createdNotes: string[] = [];

const notesPlugin: Plugin = {
	name: "client-e2e-notes-plugin",
	operations: {
		notes: {
			create: defineWrite({
				input: z.object({ title: z.string() }),
				run: async ({ title }) => {
					createdNotes.push(title);
					return { title };
				},
			}),
		},
	},
};

let t: AiTest;
let token: string;

beforeEach(async () => {
	createdNotes.length = 0;
	t = await startAiTest([ai(), notesPlugin]);
	const admin = await t.monti.admin.create({ email: "admin@example.com", password: "password1234" });
	token = admin.token;
});

afterEach(async () => {
	await t.close();
});

function memoryFetch(handler: (request: Request) => Promise<Response>, cookie?: string): AiFetch {
	return async (input, init) => {
		const url = new URL(String(input), "http://localhost");
		const headers = new Headers(init?.headers);
		if (cookie !== undefined) headers.set("cookie", cookie);
		return handler(new Request(url, { ...init, headers }));
	};
}

it("AI-CLI-24 실제 서버 핸들러와 붙였을 때 설정·모델 목록·대화 CRUD·단발 생성이 끝까지 동작한다", async () => {
	const keyId = await t.createKey("openai");
	t.fake.reply((request) => {
		if (request.url.pathname.endsWith("/models")) {
			return { status: 200, body: modelListBody("api.openai.com", [{ id: "gpt-4o" }, { id: "gpt-4.1" }]) };
		}
		return openaiReply("생성된 제목");
	});
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const client = createAiClient({ fetch: memoryFetch(handler, `monti_session=${token}`) });

	const updated = await client.settings.update({ keyId, model: "gpt-4o" });
	const fetched = await client.settings.get();
	const models = await client.models.list({ keyId });
	const created = await client.conversations.create({ title: "종단간 대화" });
	const listed = await client.conversations.list();
	const detail = await client.conversations.get({ id: created.id });
	const completed = await client.complete({ prompt: "제목 추천" });
	const deleted = await client.conversations.delete({ id: created.id });

	let afterDelete: unknown;
	try {
		await client.conversations.get({ id: created.id });
	} catch (error) {
		afterDelete = error;
	}

	// AI-CLI-24.1
	expect({ updated, fetched }).toEqual({
		updated: { keyId, model: "gpt-4o" },
		fetched: { keyId, model: "gpt-4o" },
	});
	// AI-CLI-24.2
	expect(models).toEqual([{ id: "gpt-4o" }, { id: "gpt-4.1" }]);
	// AI-CLI-24.3
	expect({ created, listed, detail }).toMatchObject({
		created: {
			id: created.id,
			title: "종단간 대화",
			createdAt: expect.any(String),
			updatedAt: expect.any(String),
		},
		listed: [
			{
				id: created.id,
				title: "종단간 대화",
				createdAt: expect.any(String),
				updatedAt: expect.any(String),
			},
		],
		detail: {
			id: created.id,
			title: "종단간 대화",
			createdAt: expect.any(String),
			updatedAt: expect.any(String),
			messages: [],
		},
	});
	// AI-CLI-24.4
	expect(completed).toEqual({ value: "생성된 제목" });
	// AI-CLI-24.5
	expect({
		deleted,
		error: afterDelete instanceof AiClientError ? { status: afterDelete.status, code: afterDelete.code } : null,
	}).toEqual({
		deleted: undefined,
		error: { status: 404, code: "NOT_FOUND" },
	});
});

it("AI-CLI-25 실제 서버 핸들러와 DefaultChatTransport로 연결해 저장형 채팅·도구 승인·임시 채팅을 스트리밍할 수 있다", async () => {
	await t.useDefault();
	t.fake.reply(
		inOrder([
			streamReply(openaiToolCalls([{ id: "call_1", name: "notes_create", input: { title: "승인된 메모" } }])),
			streamReply(openaiText("메모를 만들었습니다")),
			streamReply(openaiText("임시 답변입니다")),
		]),
	);
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const client = createAiClient({ fetch: memoryFetch(handler, `monti_session=${token}`) });
	const conversation = await client.conversations.create({ title: "트랜스포트 대화" });

	const storedTransport = new DefaultChatTransport(client.chatTransportOptions({ conversationId: conversation.id }));
	const userMessages: UIMessage[] = [{ id: "u-1", role: "user", parts: [{ type: "text", text: "메모를 만들어줘" }] }];
	const firstChunks = await readAll(
		await storedTransport.sendMessages({
			trigger: "submit-message",
			chatId: conversation.id,
			messageId: undefined,
			messages: userMessages,
			abortSignal: undefined,
		}),
	);
	const afterFirst = await client.conversations.get({ id: conversation.id });
	const approvalId = toolParts(afterFirst.messages)[0]?.approval?.id ?? "";

	const respondedMessages: UIMessage[] = afterFirst.messages.map((message) => ({
		...message,
		parts: message.parts.map((part) =>
			part.type.startsWith("tool-") && "state" in part && part.state === "approval-requested"
				? { ...part, state: "approval-responded", approval: { id: approvalId, approved: true } }
				: part,
		),
	})) as UIMessage[];
	const secondChunks = await readAll(
		await storedTransport.sendMessages({
			trigger: "submit-message",
			chatId: conversation.id,
			messageId: undefined,
			messages: respondedMessages,
			abortSignal: undefined,
		}),
	);

	const ephemeralTransport = new DefaultChatTransport(client.chatTransportOptions());
	const ephemeralChunks = await readAll(
		await ephemeralTransport.sendMessages({
			trigger: "submit-message",
			chatId: "bubble",
			messageId: undefined,
			messages: [{ id: "e-1", role: "user", parts: [{ type: "text", text: "임시 요청" }] }],
			abortSignal: undefined,
		}),
	);
	const listAfter = await client.conversations.list();

	// AI-CLI-25.1
	expect({
		hasApprovalChunk: firstChunks.some((chunk) => chunk.type === "tool-approval-request"),
		savedCount: afterFirst.messages.length,
	}).toEqual({ hasApprovalChunk: true, savedCount: 2 });
	// AI-CLI-25.2
	expect({
		createdNotes,
		replyText: secondChunks
			.filter((chunk) => chunk.type === "text-delta")
			.map((chunk) => chunk.delta)
			.join(""),
	}).toEqual({ createdNotes: ["승인된 메모"], replyText: "메모를 만들었습니다" });
	// AI-CLI-25.3
	expect({
		ephemeralText: ephemeralChunks
			.filter((chunk) => chunk.type === "text-delta")
			.map((chunk) => chunk.delta)
			.join(""),
		conversationIds: listAfter.map((item) => item.id),
	}).toEqual({ ephemeralText: "임시 답변입니다", conversationIds: [conversation.id] });
});

it("AI-CLI-26 실제 서버 핸들러에 쿠키 없이 클라이언트로 요청하면 미인증 오류로 거절된다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const client = createAiClient({ fetch: memoryFetch(handler) });

	let caught: unknown;
	try {
		await client.settings.get();
	} catch (error) {
		caught = error;
	}

	// AI-CLI-26.1
	expect(caught instanceof AiClientError ? { status: caught.status, code: caught.code } : null).toEqual({
		status: 401,
		code: "UNAUTHORIZED",
	});
});
