import { expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { answered, conversation, type FakeAi, fakeAi, httpError, said, toolPart, waiting } from "./__test__/fake-ai.ts";
import {
	alertText,
	cardButton,
	cardStatuses,
	cards,
	input,
	open,
	pluginOf,
	row,
	runAt,
	send,
	settle,
	threadText,
} from "./__test__/harness.tsx";

const publicationInput = {
	id: "e1",
	locale: "ko",
	published_at: "2026-03-01T12:30:00.000Z",
	expected_version: "v1:1:123",
	expected_published_version: null,
};

const answers = (...approvals: [string, boolean][]) => ({
	conversationId: "conv-1",
	approvals: approvals.map(([approvalId, approved]) => ({ approvalId, approved })),
});

/** 승인을 묻고 끝난 대화를 연다. */
async function openWaiting(...requests: [tool: string, approvalId: string][]) {
	const ai = fakeAi({
		conversations: [
			waiting(
				...requests.map(([tool, id]) =>
					toolPart(tool, id, "approval-requested", tool === "entries_publish" ? publicationInput : undefined),
				),
			),
		],
	});
	const screen = open(pluginOf(ai), "agent");
	await row("승인할 대화").click();
	await cardButton("승인").findElement();
	return { ai, ...screen };
}

/** 새 메시지의 답이 승인을 묻고 끝난 상태. */
async function askedBy(ai: FakeAi, tool: string, approvalId: string, input?: { id: string }) {
	const screen = open(pluginOf(ai), "agent");
	await send("부탁해");
	const run = await runAt(ai, 1);
	run.ask(tool, approvalId, input);
	run.end();
	return screen;
}

const enabled = () =>
	[cardButton("거절"), cardButton("승인")].map((target) => !(target.element() as HTMLButtonElement).disabled);

test("AI-ADM-25 승인이 필요한 도구를 승인하면 서버에 전달해 도구 완료 청크가 도착하는 시점에 해당 리소스 캐시를 한 번 무효화한다", async () => {
	const oldInput = {
		id: publicationInput.id,
		locale: publicationInput.locale,
		published_at: publicationInput.published_at,
		expected_updated_at: "2026-03-05T13:31:00.000Z",
		expected_published: null,
	};
	const oldAi = fakeAi({
		conversations: [waiting(toolPart("entries_publish", "old", "approval-requested", oldInput))],
	});
	const old = open(pluginOf(oldAi), "agent");
	await row("승인할 대화").click();
	await cardButton("승인").findElement();
	const oldText = cards()[0]?.textContent ?? "";
	await old.endSession();
	const ai = fakeAi();
	const { invalidate } = await askedBy(ai, "entries_publish", "appr-1", publicationInput);
	// AI-ADM-25.1
	await expect.poll(cardStatuses).toEqual(["pending"]);
	const text = cards()[0]?.textContent ?? "";
	// AI-ADM-25.8
	expect([
		text.includes("expected_version"),
		text.includes("expected_published_version"),
		text.includes(publicationInput.expected_version),
		oldText.includes("expected_updated_at"),
		oldText.includes("expected_published"),
		oldText.includes(oldInput.expected_updated_at),
	]).toEqual([false, false, false, false, false, false]);
	// AI-ADM-25.9
	expect([
		text.includes("한국어"),
		text.includes(
			new Intl.DateTimeFormat("ko", { dateStyle: "medium", timeStyle: "short" }).format(
				new Date(publicationInput.published_at),
			),
		),
	]).toEqual([true, true]);
	await cardButton("승인").click();
	const run = await runAt(ai, 2);
	// AI-ADM-25.2
	expect(run.body).toEqual(answers(["appr-1", true]));
	await settle();
	// AI-ADM-25.3
	expect(invalidate).not.toHaveBeenCalled();
	run.complete("appr-1");
	// AI-ADM-25.4
	await expect.poll(() => invalidate.mock.calls).toEqual([["entries", "revisions"]]);
	run.answer("발행을 마쳤어요");
	// AI-ADM-25.7
	await expect.poll(threadText).toContain("발행을 마쳤어요");
	// AI-ADM-25.5
	await expect.poll(cardStatuses).toEqual(["approved"]);
	// AI-ADM-25.6
	expect(invalidate).toHaveBeenCalledTimes(1);
});

test("AI-ADM-26 승인이 필요한 도구를 거절하면 거절 결과를 서버에 전달하고 캐시를 무효화하지 않는다", async () => {
	const ai = fakeAi();
	const { invalidate } = await askedBy(ai, "trash_move", "appr-2");
	await cardButton("거절").click();
	const run = await runAt(ai, 2);
	// AI-ADM-26.1
	expect(run.body).toEqual(answers(["appr-2", false]));
	run.send({ type: "tool-output-denied", toolCallId: "call-appr-2" });
	run.answer("휴지통 이동을 취소했어요");
	// AI-ADM-26.3
	await expect.poll(threadText).toContain("휴지통 이동을 취소했어요");
	// AI-ADM-26.2
	await expect.poll(cardStatuses).toEqual(["rejected"]);
	// AI-ADM-26.4
	expect(invalidate).not.toHaveBeenCalled();
});

test("AI-ADM-27 한 차례에 승인 요청이 여러 건이면 모두 결정한 뒤에 한꺼번에 서버로 보낸다", async () => {
	const { ai, invalidate } = await openWaiting(["entries_publish", "appr-a"], ["revisions_restore", "appr-b"]);
	await cardButton("거절", 1).click();
	// AI-ADM-27.2
	await expect.poll(() => cards()[0]?.dataset.choice).toBe("rejected");
	await settle();
	// AI-ADM-27.1
	expect(ai.runs).toHaveLength(0);
	await cardButton("승인", 2).click();
	const run = await runAt(ai, 1);
	run.send({ type: "tool-output-denied", toolCallId: "call-appr-a" });
	run.complete("appr-b");
	run.answer("되돌렸어요");
	await page.getByText("되돌렸어요").findElement();
	// AI-ADM-27.3
	expect(ai.runs.map(({ body }) => body)).toEqual([answers(["appr-a", false], ["appr-b", true])]);
	// AI-ADM-27.4
	expect(invalidate.mock.calls).toEqual([["revisions", "entries"]]);
});

test("AI-ADM-28 승인을 기다리는 동안 새 메시지를 보내면 기존 승인 카드를 거절로 정리하고 새 메시지로 대화를 이어 간다", async () => {
	const { ai, badges } = await openWaiting(["entries_publish", "appr-1"]);
	await send("그 대신 제목만 바꿔 줘");
	const run = await runAt(ai, 1);
	// AI-ADM-28.1
	expect(run.body).toEqual({ conversationId: "conv-1", message: "그 대신 제목만 바꿔 줘" });
	// AI-ADM-28.2
	await expect.poll(cardStatuses).toEqual(["rejected"]);
	// AI-ADM-28.3
	await expect.poll(() => badges).toEqual({ status: undefined, page: undefined });
	run.answer("제목을 바꿨어요");
	// AI-ADM-28.4
	await expect.poll(threadText).toMatch(/그 대신 제목만 바꿔 줘.*제목을 바꿨어요/);
});

test("AI-ADM-33 과거에 쓰기 도구가 완료된 대화를 다시 열어도 캐시를 다시 무효화하지 않는다", async () => {
	const done = answered("발행을 마쳤어요", toolPart("entries_publish", "appr-old", "output-available"));
	const ai = fakeAi({ conversations: [conversation("conv-1", "지난 발행", said("발행해 줘"), done)] });
	const { invalidate } = open(pluginOf(ai), "agent");
	await row("지난 발행").click();
	// AI-ADM-33.1
	await expect.poll(threadText).toContain("발행을 마쳤어요");
	// AI-ADM-33.1
	expect(cardStatuses()).toEqual(["approved"]);
	await settle();
	// AI-ADM-33.2
	expect(invalidate).not.toHaveBeenCalled();
});

test("AI-ADM-34 승인이나 거절 요청이 진행되는 동안 중복 클릭과 반대 버튼과 새 메시지 전송을 막는다", async () => {
	const { ai } = await openWaiting(["entries_publish", "appr-1"]);
	ai.refusals.push(new Promise(() => undefined));
	await cardButton("승인").click();
	// AI-ADM-34.1
	await expect.poll(enabled).toEqual([false, false]);
	await input().fill("새 부탁");
	await userEvent.keyboard("{Enter}");
	(cardButton("거절").element() as HTMLButtonElement).click();
	await settle();
	// AI-ADM-34.2
	expect(threadText()).not.toContain("새 부탁");
	// AI-ADM-34.3
	expect(ai.runs.map(({ body }) => body)).toEqual([answers(["appr-1", true])]);
});

test("AI-ADM-35 승인 제출 후 서버에서 실행이 실패하면 서버 저장 상태와 다시 맞춰 이미 반영된 승인을 다시 보내지 않는다", async () => {
	const { ai, badges, invalidate } = await openWaiting(["entries_publish", "appr-1"]);
	ai.get.mockClear();
	ai.get.mockResolvedValueOnce(waiting(toolPart("entries_publish", "appr-1", "approval-responded")));
	await cardButton("승인").click();
	const run = await runAt(ai, 1);
	run.send({ type: "error", errorText: "AI 응답을 만드는 중 오류가 났습니다" });
	run.end();
	// AI-ADM-35.1
	await expect.poll(alertText).toContain("문제가 생겼어요");
	// AI-ADM-35.2
	expect(ai.get.mock.calls.map(([target]) => target)).toEqual([{ id: "conv-1" }]);
	// AI-ADM-35.3
	expect(cardStatuses()).toEqual(["approved"]);
	// AI-ADM-35.4
	expect(badges).toEqual({ status: undefined, page: undefined });
	await settle();
	// AI-ADM-35.5
	expect(invalidate).not.toHaveBeenCalled();
	// AI-ADM-35.6
	expect(ai.runs).toHaveLength(1);
});

test("AI-ADM-57 승인한 도구가 실행 오류로 끝나고 스트림이 정상 종료하면 캐시를 무효화하지 않는다", async () => {
	const { ai, invalidate } = await openWaiting(["entries_publish", "appr-err"]);
	await cardButton("승인").click();
	const run = await runAt(ai, 1);
	run.send({
		type: "tool-output-error",
		toolCallId: "call-appr-err",
		errorText: "검토한 뒤 발행본이 바뀌었다",
		dynamic: true,
	});
	run.answer("발행에 실패했어요");
	// AI-ADM-57.2
	await expect.poll(threadText).toContain("발행에 실패했어요");
	// AI-ADM-57.1
	expect(document.querySelector('[data-slot="trace"]')).toMatchTextContent("글을 발행하지 못했어요");
	await settle();
	// AI-ADM-57.3
	expect(invalidate).not.toHaveBeenCalled();
	// AI-ADM-57.4
	expect(ai.runs).toHaveLength(1);
});

test("AI-ADM-54 원래 스트림이 아직 끝나지 않았을 때 먼저 도착한 승인 카드는 스트림이 끝날 때까지 전송되지 않는다", async () => {
	const ai = fakeAi();
	open(pluginOf(ai), "agent");
	await send("둘 다 부탁해");
	const first = await runAt(ai, 1);
	first.ask("entries_publish", "appr-1");
	await cardButton("승인").findElement();
	// AI-ADM-54.1
	expect(enabled()).toEqual([false, false]);
	(cardButton("승인").element() as HTMLButtonElement).click();
	first.ask("trash_move", "appr-2");
	await cardButton("승인", 2).findElement();
	await settle();
	// AI-ADM-54.2
	expect(ai.runs).toHaveLength(1);
	first.end();
	await cardButton("승인", 1).click();
	await cardButton("승인", 2).click();
	await runAt(ai, 2);
	await settle();
	// AI-ADM-54.3
	expect(ai.runs.slice(1).map(({ body }) => body)).toEqual([answers(["appr-1", true], ["appr-2", true])]);
});

test("AI-ADM-55 승인 제출이 서버 반영 전에 실패하면 다시 승인하거나 거절할 수 있게 돌아온다", async () => {
	const { ai } = await openWaiting(["entries_publish", "appr-1"]);
	ai.get.mockClear();
	ai.refusals.push(httpError(409, "CONFLICT"));
	await cardButton("승인").click();
	// AI-ADM-55.1
	await expect.poll(alertText).toContain("앞선 작업이 아직 끝나지 않았어요");
	// AI-ADM-55.2
	expect(ai.get).toHaveBeenCalledTimes(1);
	// AI-ADM-55.2
	expect([cardStatuses(), enabled()]).toEqual([["pending"], [true, true]]);
	await cardButton("승인").click();
	const run = await runAt(ai, 2);
	run.complete("appr-1");
	run.answer("발행을 마쳤어요");
	// AI-ADM-55.3
	await expect.poll(threadText).toContain("발행을 마쳤어요");
	// AI-ADM-55.3
	expect(run.body).toEqual(answers(["appr-1", true]));
});
