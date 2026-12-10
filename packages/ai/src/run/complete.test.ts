import { afterEach, beforeEach, expect, it } from "vitest";
import { type AiTest, countRows, startAiTest } from "../__test__/ai";
import { codeOf } from "../__test__/database";
import { inOrder, openaiReply } from "../__test__/fake-llm";
import { ai } from "./plugin";

let t: AiTest;

beforeEach(async () => {
	t = await startAiTest([ai()]);
});

afterEach(async () => {
	await t.close();
});

const STATUS = { type: "string", enum: ["draft", "published"] };

it("AI-CMP-1 기본 키와 모델로 서버 CMS 도구와 대화 저장 없이 텍스트를 1회 생성한다", async () => {
	await t.useDefault();
	t.fake.reply(inOrder([openaiReply("새 글 제목")]));

	const result = await t.ai.complete({ prompt: "제목을 한 줄로 써줘" });

	// AI-CMP-1.1
	expect(result).toEqual({ value: "새 글 제목" });
	// AI-CMP-1.2
	expect(t.fake.requests.map((request) => Object.hasOwn(Object(request.body), "tools"))).toEqual([false]);
	// AI-CMP-1.3
	expect([await countRows(t.db, "ai.conversations"), await countRows(t.db, "ai.messages")]).toEqual([0, 0]);
});

it("AI-CMP-2 schema를 넘기면 스키마에 맞는 구조화 값을 검증해 돌려준다", async () => {
	await t.useDefault();
	const article = {
		type: "object",
		properties: { title: { type: "string" }, count: { type: "number" } },
		required: ["title", "count"],
		additionalProperties: false,
	};
	t.fake.reply(
		inOrder([
			openaiReply(JSON.stringify({ value: "published" })),
			openaiReply(JSON.stringify({ value: { title: "제목", count: 2 } })),
		]),
	);

	const status = await t.ai.complete({ prompt: "상태를 골라줘", schema: STATUS });
	const summary = await t.ai.complete({ prompt: "글을 요약해줘", schema: article });

	const sent = t.fake.requests.map((request) => {
		const body = Object(request.body);
		return { tools: Object.hasOwn(body, "tools"), schema: body.text?.format?.schema };
	});
	const wrapper = { type: "object", required: ["value"], additionalProperties: false };
	// AI-CMP-2.1
	expect(sent).toMatchObject([
		{ tools: false, schema: { ...wrapper, properties: { value: STATUS } } },
		{ tools: false, schema: { ...wrapper, properties: { value: article } } },
	]);
	// AI-CMP-2.2
	expect([status, summary]).toEqual([{ value: "published" }, { value: { title: "제목", count: 2 } }]);
});

it("AI-CMP-3 기본 키나 모델이 설정되지 않았으면 단발 생성을 거절한다", async () => {
	const withoutKey = await codeOf(t.ai.complete({ prompt: "요약" }));
	const keyId = await t.createKey("openai");
	await t.ai.settings.update({ keyId });
	const withoutModel = await codeOf(t.ai.complete({ prompt: "요약" }));

	// AI-CMP-3.1
	expect([withoutKey, withoutModel]).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
});

it("AI-CMP-4 모델 응답이 schema에 맞지 않으면 단발 생성이 실패한다", async () => {
	await t.useDefault();
	t.fake.reply(inOrder([openaiReply(JSON.stringify({ value: "archived" }))]));

	// AI-CMP-4.1
	await expect(t.ai.complete({ prompt: "상태를 골라줘", schema: STATUS })).rejects.toThrow();
});

it("AI-CMP-5 signal이 취소되면 단발 생성 요청을 중단한다", async () => {
	await t.useDefault();
	const controller = new AbortController();
	controller.abort();

	const error = await t.ai.complete({ prompt: "요약", signal: controller.signal }).catch((caught: unknown) => caught);

	// AI-CMP-5.1
	expect({ name: Object(error).name, hits: t.fake.hits }).toEqual({ name: "AbortError", hits: [] });
});
