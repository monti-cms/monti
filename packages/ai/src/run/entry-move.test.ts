import { randomUUID } from "node:crypto";
import { asSchema, type JSONSchema7 } from "ai";
import { expect, it, vi } from "vitest";
import { type AiTest, readAll, startAiTest, toolParts } from "../__test__/ai";
import { inOrder, openaiText, openaiToolCalls, streamReply } from "../__test__/fake-llm";
import { buildTools } from "../tools/build";
import { ai } from "./plugin";
import { startAi } from "./start";

/** 실제 글과 LLM 대역을 가진 독립 엔진을 실행한다. */
async function withEngine(exclude: string[], check: (t: AiTest) => Promise<void>): Promise<void> {
	const t = await startAiTest([ai({ exclude })], {
		locales: ["ko"],
		collections: { posts: { body: true, fields: { title: { type: "text" }, summary: { type: "text" } } } },
	});
	const { useDefault: setDefaultModel } = t;
	try {
		await setDefaultModel();
		await check(t);
	} finally {
		vi.restoreAllMocks();
		await t.close();
	}
}

interface ModelTool {
	name: string;
	description?: string;
	parameters?: JSONSchema7;
}

/** 실제 모델 요청의 도구 목록. */
async function listedTools(t: AiTest): Promise<ModelTool[]> {
	const conversation = await t.ai.conversations.create();
	t.fake.reply(inOrder([streamReply(openaiText("확인했어요"))]));
	await readAll(await t.ai.run({ conversationId: conversation.id, message: "도구를 확인해 줘" }));
	return (Object(t.fake.requests.at(-1)?.body).tools ?? []) as ModelTool[];
}

it("AI-RUN-15 저장형 AI 엔진은 기존 글을 직접 수정하는 도구 대신 승인형 폴더 이동 도구를 노출한다", async () => {
	await withEngine([], async (t) => {
		const tools = await listedTools(t);
		const move = tools.find((tool) => tool.name === "entries_move");
		// AI-RUN-15.1
		expect(tools.map((tool) => tool.name)).not.toContain("entries_update");
		// AI-RUN-15.2
		expect({
			properties: Object.keys(move?.parameters?.properties ?? {}).sort(),
			required: [...(move?.parameters?.required ?? [])].sort(),
		}).toEqual({
			properties: ["folder_id", "ids"],
			required: ["folder_id", "ids"],
		});
		// AI-RUN-15.3
		expect(move?.description).toContain("folder_id가 null이면 루트");
	});
});

it("AI-RUN-16 글 수정 작업이나 글 리소스 전체를 제외하면 분리한 폴더 이동 도구도 모델에 노출하지 않는다", async () => {
	await withEngine(["entries.update"], async (t) => {
		const names = (await listedTools(t)).map((tool) => tool.name);
		// AI-RUN-16.1
		expect(names.filter((name) => ["entries_update", "entries_move", "entries_get"].includes(name))).toEqual([
			"entries_get",
		]);
	});
	await withEngine(["entries.*"], async (t) => {
		const names = (await listedTools(t)).map((tool) => tool.name);
		// AI-RUN-16.2
		expect(names.filter((name) => name.startsWith("entries_"))).toEqual([]);
	});
});

/** 내용이 있는 작업본과 발행본을 가진 실제 글 두 개. */
async function createEntries(t: AiTest) {
	const ids: string[] = [];
	for (const index of [1, 2]) {
		const entry = await t.monti.entries.create({
			collection: "posts",
			locale: "ko",
			slug: `entry-${index}`,
			fields: { title: `제목 ${index}`, summary: `요약 ${index}` },
			body: { blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text: `본문 ${index}` }] }] },
		});
		await t.monti.entries.publish({
			id: entry.id,
			locale: "ko",
			expected_version: entry.version,
			expected_published_version: entry.published_version,
		});
		await t.monti.entries.update({
			id: entry.id,
			locale: "ko",
			fields: { title: `제목 ${index}`, summary: `고친 요약 ${index}` },
		});
		ids.push(entry.id);
	}
	const folder = await t.monti.folders.create({ scope: "posts", name: "이동할 폴더" });
	return { ids, folderId: folder.id };
}

/** 같은 글의 작업본과 발행본을 실제로 조회한다. */
function entryCopies(t: AiTest, ids: readonly string[]) {
	return Promise.all(
		ids.map((id) => Promise.all([true, false].map((draft) => t.monti.entries.get({ id, locale: "ko", draft })))),
	);
}

type EntryCopies = Awaited<ReturnType<typeof entryCopies>>;
function locations(copies: EntryCopies) {
	return copies.map(([draft]) => draft.folder_id);
}
function unchangedCopies(copies: EntryCopies) {
	return copies.map((each) => each.map(({ folder_id: _folderId, ...copy }) => copy));
}

/** 대역이 이동 요청을 반환해 실제 대화에 승인 대기를 저장한다. */
async function pendingMove(t: AiTest, input: unknown) {
	const conversation = await t.ai.conversations.create();
	t.fake.reply(
		inOrder([
			streamReply(openaiToolCalls([{ id: "call_move", name: "entries_move", input }])),
			streamReply(openaiText("요청을 확인했어요")),
		]),
	);
	await readAll(await t.ai.run({ conversationId: conversation.id, message: "글을 옮겨 줘" }));
	const part = toolParts((await t.ai.conversations.get({ id: conversation.id })).messages)[0];
	if (part?.state !== "approval-requested" || !part.approval?.id)
		throw new Error("폴더 이동 승인 대기가 저장되지 않았습니다");
	return { id: conversation.id, approvalId: part.approval.id };
}

async function approveMove(t: AiTest, pending: Awaited<ReturnType<typeof pendingMove>>) {
	t.fake.reply(inOrder([streamReply(openaiText("확인했어요"))]));
	const chunks = await readAll(
		await t.ai.run({ conversationId: pending.id, approvals: [{ approvalId: pending.approvalId, approved: true }] }),
	);
	const parts = toolParts((await t.ai.conversations.get({ id: pending.id })).messages);
	return { chunks, state: parts[0]?.state };
}

it("AI-RUN-19 승인한 글 이동은 지정한 글의 폴더만 변경한다", async () => {
	await withEngine([], async (t) => {
		const { ids, folderId } = await createEntries(t);
		const before = await entryCopies(t, ids);
		const update = vi.spyOn(t.monti.entries, "update");
		t.ai = await startAi({ db: t.db, monti: t.monti });
		const toFolder = { ids, folder_id: folderId };
		const toRoot = { ids, folder_id: null };
		const first = await pendingMove(t, toFolder);
		const firstPendingCalls = update.mock.calls.length;
		const move = await approveMove(t, first);
		const afterMove = await entryCopies(t, ids);
		const second = await pendingMove(t, toRoot);
		const secondPendingCalls = update.mock.calls.length;
		const root = await approveMove(t, second);
		const afterRoot = await entryCopies(t, ids);
		// AI-RUN-19.1
		expect({ pendingCalls: [firstPendingCalls, secondPendingCalls], calls: update.mock.calls }).toEqual({
			pendingCalls: [0, 1],
			calls: [[toFolder], [toRoot]],
		});
		// AI-RUN-19.2
		expect([move.state, root.state]).toEqual(["output-available", "output-available"]);
		// AI-RUN-19.3
		expect([locations(afterMove), locations(afterRoot)]).toEqual([
			[folderId, folderId],
			[null, null],
		]);
		// AI-RUN-19.4
		expect([unchangedCopies(afterMove), unchangedCopies(afterRoot)]).toEqual([
			unchangedCopies(before),
			unchangedCopies(before),
		]);
	});
});

it("AI-RUN-20 폴더 이동 도구는 Core의 이동 입력 명세를 사용하고 잘못된 입력이나 이동 불가 대상을 전체 거절한다", async () => {
	await withEngine([], async (t) => {
		const { ids, folderId } = await createEntries(t);
		const before = await entryCopies(t, ids);
		const spec = t.monti.spec().find((operation) => operation.name === "entries.update");
		const branches = (spec?.input.anyOf ?? spec?.input.oneOf) as JSONSchema7[];
		const coreMove = branches.find((branch) => Object.hasOwn(branch.properties ?? {}, "ids"));
		const built = buildTools(t.monti, { entryUpdate: "move-only" });
		const move = built.tools.entries_move;
		// AI-RUN-20.1
		expect(move ? await asSchema(move.inputSchema).jsonSchema : null).toEqual(coreMove);
		const malformed = [
			{ id: ids[0], fields: { summary: "지울 수 없는 요약" } },
			{ ids, folder_id: folderId, id: ids[0], fields: { summary: "지울 수 없는 요약" } },
			{ ids, folder_id: folderId, slug: "바뀐-슬러그" },
			{ ids, folder_id: folderId, body: { blocks: [] } },
			{ ids },
			{ folder_id: folderId },
		];
		const invalid = [];
		for (const input of malformed) {
			const result = await approveMove(t, await pendingMove(t, input));
			invalid.push({
				error: result.chunks.some((chunk) => chunk.type === "tool-output-error"),
				copies: await entryCopies(t, ids),
			});
		}
		// AI-RUN-20.2
		expect(invalid).toEqual(malformed.map(() => ({ error: true, copies: before })));
		const missing = await approveMove(t, await pendingMove(t, { ids: [...ids, randomUUID()], folder_id: folderId }));
		// AI-RUN-20.3
		expect({
			error: missing.chunks.some((chunk) => chunk.type === "tool-output-error"),
			copies: await entryCopies(t, ids),
		}).toEqual({ error: true, copies: before });
	});
});
