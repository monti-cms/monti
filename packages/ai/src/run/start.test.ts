import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it } from "vitest";
import { type AiTest, readAll, startAiTest } from "../__test__/ai";
import { codeOf } from "../__test__/database";
import { inOrder, openaiText, streamReply } from "../__test__/fake-llm";
import { ai } from "./plugin";

let t: AiTest;

beforeEach(async () => {
	t = await startAiTest([ai()]);
});

afterEach(async () => {
	await t.close();
});

it("AI-CNV-1 제목 없이 만들면 빈 제목으로, 제목을 주면 그 제목으로 대화를 만든다", async () => {
	const first = await t.ai.conversations.create();
	const second = await t.ai.conversations.create({ title: "둘째 대화" });

	// AI-CNV-1.1
	expect([first.title, second.title]).toEqual(["", "둘째 대화"]);
	// AI-CNV-1.2
	expect([first, second]).toEqual([
		{ id: expect.any(String), title: "", createdAt: expect.any(Date), updatedAt: expect.any(Date) },
		{ id: expect.any(String), title: "둘째 대화", createdAt: expect.any(Date), updatedAt: expect.any(Date) },
	]);
});

it("AI-CNV-2 대화 목록은 가장 최근에 갱신된 대화부터 돌려준다", async () => {
	await t.useDefault();
	const first = await t.ai.conversations.create({ title: "첫 대화" });
	const second = await t.ai.conversations.create({ title: "둘째 대화" });
	t.fake.reply(inOrder([streamReply(openaiText("반가워요"))]));

	await readAll(await t.ai.run({ conversationId: first.id, message: "안녕" }));
	const list = await t.ai.conversations.list();

	// AI-CNV-2.1
	expect(list.map((conversation) => conversation.id)).toEqual([first.id, second.id]);
	// AI-CNV-2.2
	expect(list[0].updatedAt.getTime()).toBeGreaterThanOrEqual(list[1].updatedAt.getTime());
});

it("AI-CNV-3 대화를 삭제하면 그 대화와 메시지가 함께 지워진다", async () => {
	await t.useDefault();
	const conversation = await t.ai.conversations.create();
	t.fake.reply(inOrder([streamReply(openaiText("반가워요"))]));
	await readAll(await t.ai.run({ conversationId: conversation.id, message: "안녕" }));

	await t.ai.conversations.delete({ id: conversation.id });

	// AI-CNV-3.1
	expect((await t.ai.conversations.list()).map((item) => item.id)).not.toContain(conversation.id);
	// AI-CNV-3.2
	expect(
		await t.db.selectFrom("ai.messages").select("id").where("conversation_id", "=", conversation.id).execute(),
	).toEqual([]);
});

it("AI-CNV-4 존재하지 않거나 형식이 잘못된 ID로는 대화를 조회할 수 없다", async () => {
	const codes = [
		await codeOf(t.ai.conversations.get({ id: randomUUID() })),
		await codeOf(t.ai.conversations.get({ id: "uuid-아님" })),
	];

	// AI-CNV-4.1
	expect(codes).toEqual(["NOT_FOUND", "NOT_FOUND"]);
});

it("AI-CNV-5 존재하지 않거나 형식이 잘못된 ID로는 대화를 삭제할 수 없다", async () => {
	const codes = [
		await codeOf(t.ai.conversations.delete({ id: randomUUID() })),
		await codeOf(t.ai.conversations.delete({ id: "uuid-아님" })),
	];

	// AI-CNV-5.1
	expect(codes).toEqual(["NOT_FOUND", "NOT_FOUND"]);
});
