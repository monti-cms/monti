import { expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
	answered,
	conversation,
	deferred,
	type FakeAi,
	failure,
	fakeAi,
	httpError,
	NO_SETTINGS,
	said,
} from "./__test__/fake-ai.ts";
import {
	alertText,
	button,
	input,
	open,
	pluginOf,
	row,
	runAt,
	screenText,
	send,
	settle,
	threadText,
	titles,
} from "./__test__/harness.tsx";

const draft = () => (input().element() as HTMLTextAreaElement).value;
const bodies = (ai: FakeAi) => ai.runs.map((run) => run.body);
const one = () => conversation("conv-1", "기존 대화", said("첫 질문"), answered("저장된 응답"));

/** 대화를 시작해 `text`까지 흘러든 상태. */
async function streaming(ai: FakeAi, text: string) {
	open(pluginOf(ai), "agent");
	await send("길게 말해 줘");
	const run = await runAt(ai, 1);
	run.text(text);
	await page.getByText(text).findElement();
	return run;
}

test("AI-ADM-21 기본 AI 키나 모델이 설정되지 않았으면 대화 입력 대신 설정 안내를 보여 준다", async () => {
	open(pluginOf(fakeAi({ settings: NO_SETTINGS })), "agent");
	// AI-ADM-21.1
	await expect.poll(() => page.getByText("기본 AI 모델을 먼저 골라 주세요").element()).toBeVisible();
	// AI-ADM-21.2
	expect(page.getByRole("link").element()).toHaveAttribute("href", "/cms/settings/ai/model");
	// AI-ADM-21.3
	expect(input().elements()).toHaveLength(0);
});

test("AI-ADM-22 새 대화에서 첫 메시지를 보내면 대화를 만든 뒤 스트림이 끝나기 전부터 응답을 실시간으로 표시한다", async () => {
	const ai = fakeAi({ conversations: [one()] });
	open(pluginOf(ai), "agent");
	await send("초안 제목 추천해 줘");
	const run = await runAt(ai, 1);
	run.text("안녕");
	// AI-ADM-22.4
	await expect.poll(threadText).toMatch(/안녕$/);
	// AI-ADM-22.3
	expect(threadText()).toContain("초안 제목 추천해 줘");
	// AI-ADM-22.1
	expect(ai.create).toHaveBeenCalledTimes(1);
	// AI-ADM-22.2
	expect(bodies(ai)).toEqual([{ conversationId: "conv-2", message: "초안 제목 추천해 줘" }]);
	run.answer("하세요");
	// AI-ADM-22.5
	await expect.poll(threadText).toContain("안녕하세요");
	// AI-ADM-22.6
	expect(titles()).toEqual(["초안 제목 추천해 줘", "기존 대화"]);
});

test("AI-ADM-23 응답이 흐르는 중에 멈추기 버튼을 누르면 스트림을 중단하고 새 메시지를 보낼 수 있게 돌아온다", async () => {
	const ai = fakeAi();
	const run = await streaming(ai, "답변 생성 중");
	await button("멈추기").click();
	// AI-ADM-23.1
	expect(run.signal.aborted).toBe(true);
	// AI-ADM-23.2
	expect(threadText()).toContain("답변 생성 중");
	await send("짧게 다시 말해 줘");
	const next = await runAt(ai, 2);
	// AI-ADM-23.3
	expect(next.body).toEqual({ conversationId: "conv-1", message: "짧게 다시 말해 줘" });
	next.answer("짧은 요약입니다");
	// AI-ADM-23.4
	await expect.poll(threadText).toMatch(/답변 생성 중.*짧은 요약입니다/);
});

test("AI-ADM-24 읽기 도구 실행 과정은 대화에 표시하되 캐시는 무효화하지 않는다", async () => {
	const ai = fakeAi();
	const { invalidate } = open(pluginOf(ai), "agent");
	await send("글 좀 찾아 줘");
	const run = await runAt(ai, 1);
	run.tool("entries_list");
	run.tool("data_export");
	run.answer("두 편을 찾았어요");
	// AI-ADM-24.2
	await expect.poll(threadText).toContain("두 편을 찾았어요");
	await button("한 일 2가지").click();
	// AI-ADM-24.1
	await expect
		.poll(() => document.querySelector('[data-slot="trace"]'))
		.toMatchTextContent(/글 목록을 확인했어요.*데이터 내보내기를 실행했어요/);
	// AI-ADM-24.3
	expect(invalidate).not.toHaveBeenCalled();
});

test("AI-ADM-58 응답을 멈춘 직후 서버 잠금이 아직 남아 충돌이 나면 입력을 보존하고 잠금이 풀린 뒤 같은 대화에서 다시 보낼 수 있다", async () => {
	const ai = fakeAi();
	await streaming(ai, "답변 생성 중");
	await button("멈추기").click();
	ai.refusals.push(httpError(409, "CONFLICT"));
	await send("다시 물어볼게");
	// AI-ADM-58.1
	await expect.poll(alertText).toContain("앞선 작업이 아직 끝나지 않았어요");
	// AI-ADM-58.2
	expect(draft()).toBe("다시 물어볼게");
	await button("보내기").click();
	const run = await runAt(ai, 3);
	// AI-ADM-58.3
	expect(run.body).toEqual({ conversationId: "conv-1", message: "다시 물어볼게" });
	run.answer("정리된 응답");
	// AI-ADM-58.4
	await expect.poll(threadText).toContain("정리된 응답");
});

test("AI-ADM-56 새 대화를 만드는 동안 중복 전송을 막아 대화와 실행을 한 번씩만 호출한다", async () => {
	const ai = fakeAi();
	const creating = deferred<ReturnType<typeof conversation>>();
	ai.create.mockReturnValueOnce(creating.promise);
	open(pluginOf(ai), "agent");
	await send("제목 추천해 줘");
	// AI-ADM-56.1
	await expect.poll(() => button("보내기").element()).toBeDisabled();
	await input().click();
	await userEvent.keyboard("{Enter}");
	creating.resolve(conversation("conv-1", "제목 추천해 줘"));
	(await runAt(ai, 1)).answer("추천이에요");
	await page.getByText("추천이에요").findElement();
	await settle();
	// AI-ADM-56.2
	expect(ai.create).toHaveBeenCalledTimes(1);
	// AI-ADM-56.3
	expect(ai.runs).toHaveLength(1);
});

test("AI-ADM-40 공백만 입력하면 대화를 만들거나 실행 요청을 보내지 않는다", async () => {
	const ai = fakeAi();
	open(pluginOf(ai), "agent");
	await input().fill("   \n  ");
	// AI-ADM-40.1
	expect(button("보내기").element()).toBeDisabled();
	await userEvent.keyboard("{Enter}");
	await settle();
	// AI-ADM-40.2
	expect(ai.create).not.toHaveBeenCalled();
	// AI-ADM-40.3
	expect(ai.runs).toHaveLength(0);
});

test("AI-ADM-41 새 대화 생성이 실패하면 실행 요청을 보내지 않고 입력하던 글을 유지한 채 안전한 오류를 안내한다", async () => {
	const ai = fakeAi();
	ai.create.mockRejectedValueOnce(failure(500, "INTERNAL_ERROR", "sk-create-secret"));
	open(pluginOf(ai), "agent");
	await send("발행 일정 정리해 줘");
	// AI-ADM-41.3
	await expect.poll(alertText).toContain("서버에 문제가 생겼어요");
	// AI-ADM-41.2
	expect(draft()).toBe("발행 일정 정리해 줘");
	// AI-ADM-41.1
	expect(ai.runs).toHaveLength(0);
	// AI-ADM-41.4
	expect(screenText()).not.toContain("sk-create-secret");
});

test("AI-ADM-42 대화 생성 뒤 실행 요청이 서버 저장 전에 HTTP 오류로 실패하면 입력을 복구하고 재시도 시 같은 대화를 재사용한다", async () => {
	const ai = fakeAi();
	ai.refusals.push(new Response("<html>sk-run-secret</html>", { status: 500 }));
	open(pluginOf(ai), "agent");
	await send("요약해 줘");
	// AI-ADM-42.2
	await expect.poll(alertText).toContain("서버에 문제가 생겼어요");
	// AI-ADM-42.1
	expect(draft()).toBe("요약해 줘");
	// AI-ADM-42.3
	expect(screenText()).not.toMatch(/sk-run-secret|<html>/);
	await button("보내기").click();
	(await runAt(ai, 2)).answer("요약이에요");
	await page.getByText("요약이에요").findElement();
	// AI-ADM-42.4
	expect(ai.create).toHaveBeenCalledTimes(1);
	// AI-ADM-42.5
	expect(ai.runs[1]?.body).toEqual({ conversationId: "conv-1", message: "요약해 줘" });
});

test("AI-ADM-43 서버가 메시지를 저장한 뒤 SSE 스트림 오류가 나면 입력을 중복 복구하지 않고 서버 상세로 스레드를 교체한다", async () => {
	const ai = fakeAi({ conversations: [one()] });
	open(pluginOf(ai), "agent");
	await row("기존 대화").click();
	await page.getByText("저장된 응답").findElement();
	ai.get.mockClear();
	ai.get.mockResolvedValueOnce(
		conversation("conv-1", "기존 대화", said("초안 다듬어 줘"), answered("이전 기록 동기화됨")),
	);
	await send("초안 다듬어 줘");
	const run = await runAt(ai, 1);
	run.send({ type: "error", errorText: "AI 응답을 만드는 중 오류가 났습니다" });
	run.end();
	// AI-ADM-43.1
	await expect.poll(alertText).toContain("문제가 생겼어요");
	// AI-ADM-43.2
	expect(ai.get.mock.calls.map(([target]) => target)).toEqual([{ id: "conv-1" }]);
	// AI-ADM-43.3
	expect(threadText()).toBe("초안 다듬어 줘이전 기록 동기화됨");
	// AI-ADM-43.4
	expect(draft()).toBe("");
});

test("AI-ADM-39 대화를 빠르게 전환해도 이전 대화의 늦은 상세 응답이 새 대화를 덮어쓰지 않는다", async () => {
	const ai = fakeAi({
		conversations: [
			conversation("conv-a", "대화 A", said("A 질문"), answered("A의 메시지")),
			conversation("conv-b", "대화 B", said("B 질문"), answered("B의 메시지")),
		],
	});
	const late = deferred<ReturnType<typeof one>>();
	ai.get.mockReturnValueOnce(late.promise);
	open(pluginOf(ai), "agent");
	await row("대화 A").click();
	await row("대화 B").click();
	await page.getByText("B의 메시지").findElement();
	late.resolve(conversation("conv-a", "대화 A", said("A 질문"), answered("A의 메시지")));
	await settle();
	// AI-ADM-39.1
	expect(threadText()).toContain("B의 메시지");
	// AI-ADM-39.2
	expect(threadText()).not.toContain("A의 메시지");
});

test("AI-ADM-53 대화를 빠르게 전환해도 이전 대화의 늦은 조회 실패가 새 대화를 오류 화면으로 바꾸지 않는다", async () => {
	const ai = fakeAi({
		conversations: [
			conversation("conv-a", "대화 A"),
			conversation("conv-b", "대화 B", said("B 질문"), answered("B의 메시지")),
		],
	});
	const late = deferred<never>();
	ai.get.mockReturnValueOnce(late.promise);
	open(pluginOf(ai), "agent");
	await row("대화 A").click();
	await row("대화 B").click();
	await page.getByText("B의 메시지").findElement();
	late.reject(failure(500, "INTERNAL_ERROR"));
	await settle();
	// AI-ADM-53.1
	expect(threadText()).toContain("B의 메시지");
	// AI-ADM-53.2
	expect(page.getByRole("alert").elements()).toHaveLength(0);
});

test("AI-ADM-45 선택한 대화 상세를 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다", async () => {
	const ai = fakeAi({ conversations: [one()] });
	ai.get.mockRejectedValueOnce(failure(500, "INTERNAL_ERROR"));
	open(pluginOf(ai), "agent");
	await row("기존 대화").click();
	// AI-ADM-45.1
	await expect.poll(alertText).toContain("대화를 불러오지 못했어요");
	// AI-ADM-45.2
	expect(button("다시 시도").element()).toBeVisible();
	await button("다시 시도").click();
	// AI-ADM-45.3
	await expect.poll(threadText).toContain("저장된 응답");
});
