import { expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import aiAdmin, { createAiAdminPlugin } from "./index.ts";
import { answered, conversation, fakeAi, said, toolPart, waiting } from "./ui/__test__/fake-ai.ts";
import { button, open, pluginOf, row, runAt, screenText, send, settle, threadText } from "./ui/__test__/harness.tsx";
import { openHost } from "./ui/__test__/host.tsx";

const two = () => [
	conversation("conv-1", "첫 번째 대화", said("첫 질문"), answered("첫 번째 대화 응답")),
	conversation("conv-2", "두 번째 대화", said("둘째 질문"), answered("두 번째 대화 응답")),
];

const montiButton = () => page.getByRole("button", { name: /^Monti/ });

test("AI-ADM-1 기본 내보내기와 팩토리 함수가 AI 페이지와 설정 탭과 상태 줄 항목을 등록한다", () => {
	const plugins = [aiAdmin, createAiAdminPlugin()];
	const slots = (slot: "pages" | "settingsTabs" | "statusBar") =>
		plugins.map((plugin) => plugin[slot]?.map(({ id, label }) => `${id} ${label}`));
	// AI-ADM-1.1
	expect(plugins.map((plugin) => plugin.name)).toEqual(["ai", "ai"]);
	// AI-ADM-1.2
	expect(slots("pages")).toEqual([["agent 에이전트"], ["agent 에이전트"]]);
	// AI-ADM-1.3
	expect(slots("settingsTabs")).toEqual([["model AI"], ["model AI"]]);
	// AI-ADM-1.4
	expect(slots("statusBar")).toEqual([["chat Monti"], ["chat Monti"]]);
});

test("AI-ADM-3 플러그인 생성 시 클라이언트를 직접 넘기면 모든 AI 요청에 그 클라이언트를 사용한다", async () => {
	const ai = fakeAi();
	const transport = vi.spyOn(ai.client, "chatTransportOptions");
	const globalFetch = vi.spyOn(globalThis, "fetch");
	open(pluginOf(ai), "agent");
	await send("안녕");
	(await runAt(ai, 1)).answer("반가워요");
	// AI-ADM-3.1
	expect(ai.getSettings).toHaveBeenCalled();
	// AI-ADM-3.2
	expect(ai.list).toHaveBeenCalled();
	// AI-ADM-3.2
	expect(ai.create).toHaveBeenCalledTimes(1);
	// AI-ADM-3.3
	await expect.poll(threadText).toContain("반가워요");
	// AI-ADM-3.3
	expect(transport).toHaveBeenCalledExactlyOnceWith({ conversationId: "conv-1" });
	// AI-ADM-3.4
	expect(globalFetch).not.toHaveBeenCalled();
	globalFetch.mockRestore();
});

test("AI-ADM-4 열린 대화에 승인 대기 도구가 있으면 상태 줄 단추와 사이드바 항목 배지에 건수가 표시되고 없으면 숨겨진다", async () => {
	const pending = waiting(toolPart("entries_publish", "a"), toolPart("trash_move", "b"));
	const { badges } = open(pluginOf(fakeAi({ conversations: [pending, ...two().slice(1)] })), "agent");
	await row("승인할 대화").click();
	// AI-ADM-4.1
	await expect.poll(() => badges.status).toBe(2);
	// AI-ADM-4.2
	expect(badges.page).toBe(2);
	await row("두 번째 대화").click();
	// AI-ADM-4.3
	await expect.poll(() => badges.status).toBeUndefined();
	// AI-ADM-4.4
	expect(badges.page).toBeUndefined();
});

test("AI-ADM-5 상태 줄 팝업에서 진행 중인 대화가 에이전트 페이지로 옮겨도 끊기지 않고 이어진다", async () => {
	const ai = fakeAi();
	const { show } = open(pluginOf(ai), "popup");
	await send("이야기해 줘");
	const run = await runAt(ai, 1);
	run.text("첫 문장 ");
	await page.getByText("첫 문장").findElement();
	show("agent");
	// AI-ADM-5.1
	await expect.poll(threadText).toMatch(/이야기해 줘.*첫 문장/);
	run.answer("이어진 문장");
	// AI-ADM-5.2
	await expect.poll(threadText).toContain("첫 문장 이어진 문장");
	// AI-ADM-5.3
	expect(row("이야기해 줘").element()).toHaveAttribute("aria-current", "true");
});

test("AI-ADM-6 응답이 흐르는 중에 다른 대화를 선택하면 이전 스트림을 중단하고 이전 응답이 새 대화에 섞이지 않는다", async () => {
	const ai = fakeAi({ conversations: two() });
	open(pluginOf(ai), "agent");
	await row("첫 번째 대화").click();
	await send("더 알려 줘");
	const run = await runAt(ai, 1);
	run.text("흘러드는 중");
	await page.getByText("흘러드는 중").findElement();
	await row("두 번째 대화").click();
	run.answer("늦은 글");
	// AI-ADM-6.1
	expect(run.signal.aborted).toBe(true);
	// AI-ADM-6.2
	await expect.poll(threadText).toContain("두 번째 대화 응답");
	await settle();
	// AI-ADM-6.3
	expect(threadText()).not.toMatch(/늦은 글|흘러드는 중/);
});

test("AI-ADM-7 응답이 흐르는 중에 새 대화를 누르면 이전 스트림을 중단하고 이전 응답이 빈 대화에 섞이지 않는다", async () => {
	const ai = fakeAi();
	open(pluginOf(ai), "agent");
	await send("이야기해 줘");
	const run = await runAt(ai, 1);
	run.text("흘러드는 중");
	await page.getByText("흘러드는 중").findElement();
	await button("새 대화").click();
	run.answer("늦은 글");
	// AI-ADM-7.1
	expect(run.signal.aborted).toBe(true);
	// AI-ADM-7.2
	await expect.poll(() => page.getByText("무엇을 함께 작업할까요?").element()).toBeVisible();
	await settle();
	// AI-ADM-7.3
	expect(screenText()).not.toMatch(/늦은 글|흘러드는 중/);
});

test("AI-ADM-8 플러그인 인스턴스를 따로 만들면 대화 상태와 배지가 서로 섞이지 않는다", async () => {
	const first = open(pluginOf(fakeAi({ conversations: [waiting(toolPart("entries_publish", "a"))] })), "agent");
	await row("승인할 대화").click();
	// AI-ADM-8.1
	await expect.poll(() => first.badges.status).toBe(1);
	first.show("settings");
	const second = open(pluginOf(fakeAi()), "agent");
	await page.getByText("무엇을 함께 작업할까요?").findElement();
	// AI-ADM-8.2
	expect(second.badges.status).toBeUndefined();
	// AI-ADM-8.3
	expect(screenText()).not.toContain("부탁해");
});

test("AI-ADM-29 상태 줄 Monti 팝업은 단일 플로팅 패널로 열리고 지난 대화를 선택해 전환할 수 있다", async () => {
	const ai = fakeAi({ conversations: two() });
	openHost(pluginOf(ai));
	await montiButton().click();
	await button("지난 대화").click();
	await row("두 번째 대화").findElement();
	// AI-ADM-29.1
	expect(document.querySelectorAll('[data-slot="floating-panel"]')).toHaveLength(1);
	await row("두 번째 대화").click();
	// AI-ADM-29.3
	await expect.poll(threadText).toContain("두 번째 대화 응답");
	// AI-ADM-29.2
	expect(ai.get.mock.calls.map(([input]) => input)).toEqual([{ id: "conv-2" }]);
	// AI-ADM-29.1
	expect(document.querySelectorAll('[data-slot="floating-panel"]')).toHaveLength(1);
});

test("AI-ADM-30 상태 줄 Monti 팝업에서 크게 보기를 누르면 에이전트 페이지로 이동하고 팝업을 닫는다", async () => {
	const { navigate } = openHost(pluginOf(fakeAi()));
	await montiButton().click();
	await button("크게 보기").click();
	// AI-ADM-30.1
	expect(navigate.mock.calls.map(([path]) => path)).toEqual(["/p/ai/agent"]);
	// AI-ADM-30.2
	await expect.poll(() => document.querySelector('[data-slot="floating-panel"]')).toBeNull();
});
