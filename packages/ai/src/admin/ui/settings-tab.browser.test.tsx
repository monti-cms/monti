import { expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import type { AiSettings } from "../../run/types.ts";
import { createAiAdminPlugin } from "../index.ts";
import {
	ANTHROPIC,
	deferred,
	type FakeAi,
	failure,
	fakeAi,
	NO_SETTINGS,
	OPENAI,
	SETTINGS,
} from "./__test__/fake-ai.ts";
import {
	alertText,
	button,
	GITHUB_KEY,
	OPENAI_KEY,
	open,
	optionsOf,
	pick,
	pluginOf,
	screenText,
	select,
	settle,
} from "./__test__/harness.tsx";

const SONNET = { id: "claude-sonnet-4", name: "Claude Sonnet 4" };

/** `anthropic` 키면 `Claude Sonnet 4`, `openai` 키면 `gpt-5`를 돌려준다. */
const modelsByKey = (ai: FakeAi) =>
	ai.models.mockImplementation(async ({ keyId }) => (keyId === ANTHROPIC ? [SONNET] : [{ id: "gpt-5" }]));

/** 아직 정하지 않은 설정에서 `anthropic` 키와 `Claude Sonnet 4`를 고른 상태. */
async function choosing() {
	const ai = fakeAi({ settings: NO_SETTINGS });
	modelsByKey(ai);
	const { show, endSession, queryClient } = open(pluginOf(ai), "settings");
	await pick("AI 키", /Anthropic/);
	await pick("모델", "Claude Sonnet 4");
	return Object.assign(ai, { show, endSession, queryClient });
}

/** 고르기 칸에 보이는 값. 끝의 펼침 표시(`▼`)는 뺀다. */
const shown = (name: "AI 키" | "모델") => select(name).element().textContent?.replace(/▼$/, "");
/** 구역 우측 상단의 단추. */
const sectionAction = (name: "되돌리기" | "저장") =>
	page.elementLocator(document.querySelector('[data-slot="page-section-actions"]') as HTMLElement).getByRole("button", {
		name,
		exact: true,
	});
const chosen = () => [shown("AI 키"), shown("모델")];

test("AI-ADM-2 플러그인 생성 시 넘긴 서버 주소와 요청 옵션이 AI API 요청에 적용된다", async () => {
	const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => Response.json(NO_SETTINGS));
	const options = { baseUrl: "/custom-ai", credentials: "include", headers: { "x-trace": "1" }, fetch } as const;
	open(createAiAdminPlugin(options), "settings");
	// AI-ADM-2.1
	await expect.poll(() => fetch.mock.calls[0]?.[0]).toBe("/custom-ai/settings");
	const init = fetch.mock.calls[0]?.[1];
	// AI-ADM-2.2
	expect(init?.credentials).toBe("include");
	// AI-ADM-2.3
	expect(new Headers(init?.headers).get("x-trace")).toBe("1");
});

test("AI-ADM-9 설정 AI 탭을 열면 내장 AI 공급자 키만 보여 주고 저장된 기본 키와 모델 목록을 불러온다", async () => {
	const ai = fakeAi();
	open(pluginOf(ai), "settings");
	// AI-ADM-9.3
	await expect.poll(() => chosen()).toEqual([expect.stringContaining("OpenAI · 블로그용"), "gpt-5"]);
	// AI-ADM-9.4
	expect(button("저장").element()).toBeDisabled();
	// AI-ADM-9.2
	expect(ai.models.mock.calls.map(([input]) => input)).toEqual([{ keyId: OPENAI }]);
	// AI-ADM-9.1
	expect(await optionsOf("AI 키")).toEqual([
		"선택 안 함",
		expect.stringContaining("OpenAI"),
		expect.stringContaining("Anthropic"),
	]);
});

test("AI-ADM-10 AI 키와 모델을 고르고 구역 우측 상단 저장을 누르면 변경된 설정이 서버에 반영된다", async () => {
	const ai = await choosing();
	const saving = deferred<AiSettings>();
	const reading = deferred<AiSettings>();
	ai.update.mockReturnValueOnce(saving.promise);
	await sectionAction("저장").click();
	// 저장이 끝나기 전에 다른 화면에 다녀오면 설정을 다시 읽는다. 그 조회가 옛 값을 늦게 돌려줘도 저장한 값을 덮지 않아야 한다.
	ai.show("agent");
	await button("새 대화").findElement();
	const reads = ai.getSettings.mock.calls.length;
	ai.getSettings.mockReturnValueOnce(reading.promise);
	ai.show("settings");
	await vi.waitUntil(() => ai.getSettings.mock.calls.length > reads);
	saving.resolve({ keyId: ANTHROPIC, model: SONNET.id });
	// AI-ADM-10.2
	await expect.poll(() => page.getByText("저장했어요").element()).toBeVisible();
	// AI-ADM-10.1
	expect(ai.update).toHaveBeenCalledExactlyOnceWith({
		keyId: ANTHROPIC,
		model: "claude-sonnet-4",
		expectedKeyTarget: { service: "anthropic", baseUrl: null },
	});
	// AI-ADM-10.3
	await expect.poll(() => sectionAction("저장").element().matches('[data-variant="primary"]:disabled')).toBe(true);
	reading.resolve(NO_SETTINGS);
	await settle();
	// AI-ADM-10.3
	expect(chosen()).toEqual([expect.stringContaining("Anthropic"), "Claude Sonnet 4"]);

	// 저장하던 세션이 끝나고 새 세션이 시작되면, 앞 세션의 늦은 답은 성공이든 실패든 새 세션의 저장에 섞이지 않는다.
	ai.getSettings.mockResolvedValue(NO_SETTINGS);
	for (const answer of [
		(late: ReturnType<typeof deferred<AiSettings>>) => late.resolve({ keyId: OPENAI, model: "gpt-5" }),
		(late: ReturnType<typeof deferred<AiSettings>>) => late.reject(failure(500, "INTERNAL_ERROR")),
	]) {
		const late = deferred<AiSettings>();
		ai.update.mockReturnValueOnce(late.promise);
		await pick("AI 키", /OpenAI/);
		await pick("모델", "gpt-5");
		await sectionAction("저장").click();
		await ai.endSession();
		ai.show("settings");
		await pick("AI 키", /Anthropic/);
		await pick("모델", "Claude Sonnet 4");
		await sectionAction("저장").click();
		// AI-ADM-10.1
		expect(ai.update).toHaveBeenLastCalledWith({
			keyId: ANTHROPIC,
			model: "claude-sonnet-4",
			expectedKeyTarget: { service: "anthropic", baseUrl: null },
		});
		// AI-ADM-10.2
		await expect.poll(() => page.getByText("저장했어요").element()).toBeVisible();
		answer(late);
		await settle();
		// AI-ADM-10.3
		expect([
			...chosen(),
			sectionAction("저장").element().matches('[data-variant="primary"]:disabled'),
			page.getByRole("alert").elements().length,
		]).toEqual([expect.stringContaining("Anthropic"), "Claude Sonnet 4", true, 0]);
	}
});

test("AI-ADM-59 설정 AI 탭에서 키와 모델을 바꾼 뒤 구역 우측 상단 되돌리기를 누르면 확인 창 없이 저장된 값으로 즉시 복원된다", async () => {
	const ai = fakeAi();
	modelsByKey(ai);
	open(pluginOf(ai), "settings");
	await pick("AI 키", /Anthropic/);
	await pick("모델", "Claude Sonnet 4");
	await sectionAction("되돌리기").click();
	// AI-ADM-59.2
	await expect
		.poll(() => [
			...chosen(),
			...(["되돌리기", "저장"] as const).map((name) => sectionAction(name).element().matches(":disabled")),
		])
		.toEqual([expect.stringContaining("OpenAI · 블로그용"), "gpt-5", true, true]);
	// AI-ADM-59.1
	expect([document.querySelector('[role="dialog"], [role="alertdialog"]'), ai.update.mock.calls]).toEqual([null, []]);
});

test("AI-ADM-11 저장된 기본 키를 비우고 저장하면 기본 AI 설정이 해제된다", async () => {
	const ai = fakeAi();
	open(pluginOf(ai), "settings");
	await page.getByRole("combobox", { name: "모델" }).findElement();
	await pick("AI 키", "선택 안 함");
	// AI-ADM-11.1
	await expect.poll(() => select("모델").element()).not.toMatchTextContent("gpt-5");
	// AI-ADM-11.2
	expect(select("모델").element()).toBeDisabled();
	await button("저장").click();
	// AI-ADM-11.3
	await expect.poll(() => ai.update.mock.calls).toEqual([[{ keyId: null, model: null }]]);
});

test("AI-ADM-12 등록된 AI 공급자 키가 없으면 키 추가 안내와 API 키 화면 링크를 보여 준다", async () => {
	const ai = fakeAi({ settings: NO_SETTINGS });
	const { listKeys } = open(pluginOf(ai), "settings");
	listKeys.mockResolvedValue([GITHUB_KEY]);
	// AI-ADM-12.1
	await expect.poll(() => page.getByText("등록된 AI 키가 없어요").element()).toBeVisible();
	// AI-ADM-12.2
	expect(page.getByRole("link").element()).toHaveAttribute("href", "/cms/tools/keys");
	await settle();
	// AI-ADM-12.3
	expect(ai.models).not.toHaveBeenCalled();
});

test("AI-ADM-13 관리자 표시 언어가 영어이면 설정 AI 탭과 대화 화면 문구가 영어로 표시된다", async () => {
	const { show } = open(pluginOf(fakeAi()), "settings", "en");
	// AI-ADM-13.1
	await expect.poll(() => button("Save").element()).toBeVisible();
	show("agent");
	// AI-ADM-13.2
	await expect.poll(() => button("New chat").element()).toBeVisible();
});

test("AI-ADM-14 다른 AI 키로 바꾸면 기존 모델 선택을 비우고 이전 키의 늦은 모델 목록 응답은 무시한다", async () => {
	const ai = fakeAi();
	const late = deferred<{ id: string }[]>();
	modelsByKey(ai).mockReturnValueOnce(late.promise);
	open(pluginOf(ai), "settings");
	await vi.waitUntil(() => ai.models.mock.calls.length === 1);
	await pick("AI 키", /Anthropic/);
	// AI-ADM-14.1
	await expect.poll(() => select("모델").element()).not.toMatchTextContent("gpt-5");
	// AI-ADM-14.2
	expect(ai.models.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
	late.resolve([{ id: "gpt-5-old" }]);
	await settle();
	// AI-ADM-14.3
	expect(await optionsOf("모델")).toEqual(["Claude Sonnet 4"]);
});

test("AI-ADM-15 저장된 모델이 현재 공급자 목록에 없어도 기존 선택 값으로 유지된다", async () => {
	const ai = fakeAi({ settings: { ...SETTINGS, model: "gpt-legacy-custom" } });
	ai.models.mockResolvedValue([{ id: "gpt-5" }]);
	open(pluginOf(ai), "settings");
	await select("모델").findElement();
	// AI-ADM-15.1
	expect(await optionsOf("모델")).toEqual(["gpt-legacy-custom", "gpt-5"]);
	// AI-ADM-15.1
	expect(select("모델").element()).toMatchTextContent("gpt-legacy-custom");
	// AI-ADM-15.2
	expect(button("저장").element()).toBeDisabled();
});

test("AI-ADM-16 초기 AI 설정을 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다", async () => {
	const ai = fakeAi();
	ai.getSettings.mockRejectedValueOnce(failure(500, "INTERNAL_ERROR"));
	open(pluginOf(ai), "settings");
	// AI-ADM-16.1
	await expect.poll(alertText).toContain("AI 설정을 불러오지 못했어요");
	// AI-ADM-16.2
	expect(button("다시 시도").element()).toBeVisible();
	await button("다시 시도").click();
	// AI-ADM-16.3
	await expect.poll(() => chosen()).toEqual([expect.stringContaining("OpenAI"), "gpt-5"]);
});

test("AI-ADM-17 저장된 키 목록을 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다", async () => {
	const { listKeys } = open(pluginOf(fakeAi()), "settings");
	listKeys.mockRejectedValueOnce(new Error("실패")).mockResolvedValue([OPENAI_KEY]);
	// AI-ADM-17.1
	await expect.poll(alertText).toContain("AI 설정을 불러오지 못했어요");
	// AI-ADM-17.2
	expect(button("다시 시도").element()).toBeVisible();
	await button("다시 시도").click();
	// AI-ADM-17.3
	await expect.poll(() => select("AI 키").element()).toMatchTextContent("OpenAI · 블로그용");
});

test("AI-ADM-18 선택한 키의 모델 목록을 불러오지 못하면 모델 영역에 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다", async () => {
	const ai = fakeAi();
	modelsByKey(ai).mockRejectedValueOnce(failure(500, "INTERNAL_ERROR"));
	open(pluginOf(ai), "settings");
	// AI-ADM-18.1
	await expect.poll(alertText).toContain("모델 목록을 불러오지 못했어요");
	// AI-ADM-18.1
	expect(select("AI 키").element()).toBeEnabled();
	// AI-ADM-18.2
	expect(page.getByRole("alert").getByRole("button", { name: "다시 시도" }).element()).toBeVisible();
	await button("다시 시도").click();
	await vi.waitUntil(() => page.getByRole("alert").elements().length === 0);
	// AI-ADM-18.3
	expect(await optionsOf("모델")).toEqual(["gpt-5"]);
});

test("AI-ADM-19 설정 저장 중에는 중복 요청을 막고 선택한 키가 삭제되어 거절되면 선택 값을 유지한 채 오류를 안내한다", async () => {
	const ai = await choosing();
	const saving = deferred<never>();
	ai.update.mockReturnValueOnce(saving.promise);
	const save = button("저장").element() as HTMLButtonElement;
	save.click();
	save.click();
	// AI-ADM-19.1
	await expect.poll(() => button("저장").element()).toBeDisabled();
	// 저장이 끝나기 전에 다른 화면에 다녀오고, 그사이 호스트가 쿼리를 모두 다시 불러도 잠금과 고른 값이 이어진다.
	ai.show("agent");
	await button("새 대화").findElement();
	await ai.queryClient.refetchQueries({ type: "inactive" });
	ai.show("settings");
	// 고른 값이 사라져도 `저장`은 꺼지므로, 고른 값이 남은 채 잠겼는지 함께 본다.
	// AI-ADM-19.1
	await expect
		.poll(() => [(button("저장").element() as HTMLButtonElement).disabled, shown("모델")])
		.toEqual([true, "Claude Sonnet 4"]);
	(button("저장").element() as HTMLButtonElement).click();
	// AI-ADM-19.2
	expect(ai.update).toHaveBeenCalledTimes(1);
	saving.reject(failure(400, "BAD_REQUEST"));
	// AI-ADM-19.4
	await expect.poll(alertText).toContain("AI 키와 모델을 확인해 주세요");
	// AI-ADM-19.3
	expect(chosen()).toEqual([expect.stringContaining("Anthropic"), "Claude Sonnet 4"]);
});

test("AI-ADM-20 설정 저장이 서버 오류로 실패하면 선택 값을 유지하고 원문 오류나 비밀값을 화면에 노출하지 않는다", async () => {
	const ai = await choosing();
	ai.update.mockRejectedValueOnce(failure(500, "INTERNAL_ERROR", "sk-secret-raw-token"));
	await button("저장").click();
	// AI-ADM-20.1
	await expect.poll(alertText).toContain("서버에 문제가 생겼어요");
	// AI-ADM-20.2
	expect(chosen()).toEqual([expect.stringContaining("Anthropic"), "Claude Sonnet 4"]);
	// AI-ADM-20.3
	expect(screenText()).not.toContain("sk-secret-raw-token");
});

test("AI-ADM-60 API 주소가 있는 키는 공급자 이름 대신 주소의 호스트로 고르기 목록에 보인다", async () => {
	const { listKeys, listServices } = open(pluginOf(fakeAi()), "settings");
	const kimi = { id: "key-kimi", service: "openai-compatible", name: "Kimi 작업용", last4: "9f2A" };
	listKeys.mockResolvedValue([OPENAI_KEY, { ...kimi, base_url: "https://api.moonshot.ai/v1" }]);
	listServices.mockResolvedValue([
		{ service: "openai", label: "OpenAI", plugin: "@monti-cms/ai" },
		{ service: "openai-compatible", label: "OpenAI 호환", plugin: "@monti-cms/ai" },
	]);
	await select("AI 키").findElement();
	// AI-ADM-60.1
	expect(await optionsOf("AI 키")).toEqual([
		"선택 안 함",
		"OpenAI · 블로그용 (···1a2b)",
		"api.moonshot.ai · Kimi 작업용 (···9f2A)",
	]);
});

test("AI-ADM-61 키 서비스를 불러오지 못하면 오류 안내를 보여 주고 다시 시도로 키 목록과 함께 복구된다", async () => {
	const { listKeys, listServices } = open(pluginOf(fakeAi()), "settings");
	listServices.mockRejectedValueOnce(new Error("실패"));
	// AI-ADM-61.1
	await expect.poll(alertText).toContain("AI 설정을 불러오지 못했어요");
	const before = listKeys.mock.calls.length;
	await button("다시 시도").click();
	// AI-ADM-61.2
	await expect.poll(() => select("AI 키").element()).toMatchTextContent("OpenAI · 블로그용");
	// AI-ADM-61.3
	expect(listKeys.mock.calls.length).toBe(before + 1);
});

test("AI-ADM-62 열어 둔 화면에서 키 정보를 다시 읽지 못하면 오류를 안내하고 다시 읽을 때까지 저장할 수 없다", async () => {
	const ai = fakeAi({ settings: NO_SETTINGS });
	modelsByKey(ai);
	const { listKeys, listServices, queryClient } = open(pluginOf(ai), "settings");
	await pick("AI 키", /Anthropic/);
	await pick("모델", "Claude Sonnet 4");
	for (const failing of [listServices, listKeys]) {
		await vi.waitUntil(() => (button("저장").element() as HTMLButtonElement).disabled === false);
		failing.mockRejectedValueOnce(new Error("실패"));
		await queryClient.invalidateQueries({ queryKey: ["keys"] });
		// AI-ADM-62.1
		await expect.poll(alertText).toContain("키 목록을 불러오지 못했어요");
		// AI-ADM-62.1
		expect(chosen()).toEqual([expect.stringContaining("Anthropic"), "Claude Sonnet 4"]);
		// AI-ADM-62.2
		expect(button("저장").element()).toBeDisabled();
		const before = [listKeys, listServices].map((read) => read.mock.calls.length);
		await button("다시 시도").click();
		// AI-ADM-62.4
		await expect
			.poll(() => [page.getByRole("alert").elements().length, button("저장").element().matches(":disabled")])
			.toEqual([0, false]);
		// AI-ADM-62.3
		expect([listKeys, listServices].map((read) => read.mock.calls.length)).toEqual(before.map((count) => count + 1));
	}
});

test("AI-ADM-63 고른 키의 이름과 주소와 끝 네 자리를 칸 아래에서 끝까지 볼 수 있다", async () => {
	await page.viewport(900, 800);
	const prefix = "editorial-team-shared-long-form-translation-and-drafting";
	const gateway = `https://${prefix}.gateway.example.com/openai/deployments/v1`;
	const twins = ["production", "staging"].map((stage) => ({
		id: `key-${stage}`,
		service: "openai-compatible",
		name: `${prefix}-${prefix}-${stage}`,
		last4: stage.slice(-4),
		base_url: `${gateway}/${stage}`,
	}));
	const { listKeys, listServices } = open(pluginOf(fakeAi()), "settings");
	listKeys.mockResolvedValue([OPENAI_KEY, ...twins]);
	listServices.mockResolvedValue([
		{ service: "openai", label: "OpenAI", plugin: "@monti-cms/ai" },
		{ service: "openai-compatible", label: "OpenAI 호환", plugin: "@monti-cms/ai" },
	]);
	const details = [
		...twins.map(({ name, last4, base_url }) => `${name} · ${base_url} · ••••${last4}`),
		"블로그용 · OpenAI · ••••1a2b",
	];
	for (const detail of details) {
		await pick("AI 키", new RegExp(`${detail.slice(-4)}\\)$`));
		// AI-ADM-63.1
		await expect.poll(() => select("AI 키").element()).toHaveAccessibleDescription(detail);
		const text = page.getByText(detail, { exact: true }).element();
		const line = text.getBoundingClientRect();
		const column = (text.closest("form") as HTMLElement).getBoundingClientRect();
		const clipped = [text, text.parentElement as HTMLElement].filter(
			(box) => getComputedStyle(box).overflowX !== "visible" && box.scrollWidth > box.clientWidth,
		);
		// AI-ADM-63.2
		expect([line.right <= column.right && line.right <= window.innerWidth, clipped]).toEqual([true, []]);
	}
});

test("AI-ADM-64 같은 ID의 AI 키가 다른 연결 대상으로 바뀌면 모델 선택을 다시 받는다", async () => {
	const ai = fakeAi();
	const late = deferred<{ id: string }[]>();
	ai.models.mockReturnValueOnce(late.promise);
	const { listKeys, listServices, queryClient } = open(pluginOf(ai), "settings");
	await vi.waitUntil(() => ai.models.mock.calls.length === 1);
	const first = { ...OPENAI_KEY, service: "openai-compatible", base_url: "https://api.first.example/v1" };
	listServices.mockResolvedValue([{ service: "openai-compatible", label: "OpenAI 호환", plugin: "@monti-cms/ai" }]);
	listKeys.mockResolvedValue([first]);
	ai.getSettings.mockResolvedValue({ keyId: OPENAI, model: null });
	ai.models.mockResolvedValue([{ id: "first-model" }]);
	await queryClient.invalidateQueries({ queryKey: ["keys"] });
	// AI-ADM-64.1
	await expect
		.poll(() => [
			select("모델").element().textContent?.includes("gpt-5"),
			button("저장").element().matches(":disabled"),
		])
		.toEqual([false, true]);
	const aborted = ai.models.mock.calls[0]?.[1]?.signal?.aborted;
	late.resolve([{ id: "old-late" }]);
	await settle();
	// AI-ADM-64.2
	expect([aborted, await optionsOf("모델")]).toEqual([true, ["first-model"]]);
	await pick("모델", "first-model");
	const modelCalls = ai.models.mock.calls.length;
	listKeys.mockResolvedValue([{ ...first, name: "새 이름", last4: "9abc" }]);
	await queryClient.invalidateQueries({ queryKey: ["keys"] });
	await settle();
	// AI-ADM-64.4
	expect([shown("모델"), ai.models.mock.calls.length]).toEqual(["first-model", modelCalls]);

	const second = { ...first, base_url: "https://api.second.example/v1" };
	listKeys.mockResolvedValue([second]);
	ai.models.mockResolvedValue([{ id: "second-model" }]);
	await queryClient.invalidateQueries({ queryKey: ["keys"] });
	// AI-ADM-64.1
	await expect
		.poll(() => [
			select("모델").element().textContent?.includes("first-model"),
			button("저장").element().matches(":disabled"),
		])
		.toEqual([false, true]);
	await pick("모델", "second-model");
	ai.update.mockImplementationOnce(async () => {
		listKeys.mockResolvedValue([{ ...second, base_url: "https://api.third.example/v1" }]);
		ai.models.mockResolvedValue([{ id: "third-model" }]);
		throw failure(409, "CONFLICT");
	});
	await button("저장").click();
	await vi.waitUntil(() => ai.models.mock.calls.length === modelCalls + 2);
	await settle();
	// AI-ADM-64.3
	expect([
		ai.update.mock.calls,
		button("저장").element().matches(":disabled"),
		shown("모델")?.includes("second-model"),
	]).toEqual([
		[
			[
				{
					keyId: OPENAI,
					model: "second-model",
					expectedKeyTarget: { service: second.service, baseUrl: second.base_url },
				},
			],
		],
		true,
		false,
	]);
});

test("AI-ADM-65 AI 키가 없다는 안내는 키 정보를 다시 읽지 못해도 유지한다", async () => {
	const ai = fakeAi({ settings: NO_SETTINGS });
	const { listKeys, listServices, queryClient } = open(pluginOf(ai), "settings");
	listKeys.mockResolvedValue([GITHUB_KEY]);
	await page.getByText("등록된 AI 키가 없어요").findElement();
	listKeys.mockRejectedValueOnce(new Error("실패"));
	await queryClient.invalidateQueries({ queryKey: ["keys"] });
	await page.getByText("키 목록을 불러오지 못했어요").findElement();
	const retry = button("다시 시도");
	await retry.findElement();
	// AI-ADM-65.1
	expect([
		page.getByText("등록된 AI 키가 없어요").query() !== null,
		page.getByRole("link").query()?.getAttribute("href"),
		retry.query() !== null,
	]).toEqual([true, "/cms/tools/keys", true]);
	const before = [listKeys.mock.calls.length, listServices.mock.calls.length, ai.getSettings.mock.calls.length];
	listKeys.mockResolvedValue([OPENAI_KEY]);
	await retry.click();
	await select("AI 키").findElement();
	// AI-ADM-65.2
	expect([
		listKeys.mock.calls.length - before[0],
		listServices.mock.calls.length - before[1],
		ai.getSettings.mock.calls.length - before[2],
		retry.query() === null,
		select("AI 키").query() !== null,
	]).toEqual([1, 1, 0, true, true]);
});
