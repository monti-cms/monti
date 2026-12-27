import { expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { answered, conversation, deferred, failure, fakeAi, said } from "./__test__/fake-ai.ts";
import {
	alertText,
	askDelete,
	button,
	confirmDelete,
	deleteButton,
	open,
	pluginOf,
	row,
	runAt,
	send,
	settle,
	threadText,
	titles,
} from "./__test__/harness.tsx";

const chat = (id: string, title: string) => conversation(id, title, said(`${title} 질문`), answered(`${title} 응답`));

/** 대화 둘이 있는 `에이전트` 페이지. */
function two(first: string, second: string) {
	const ai = fakeAi({ conversations: [chat("conv-1", first), chat("conv-2", second)] });
	open(pluginOf(ai), "agent");
	return ai;
}

test("AI-ADM-31 에이전트 페이지에서 대화 목록 항목을 선택하면 저장된 메시지를 불러와 표시한다", async () => {
	const ai = two("첫 번째 대화", "두 번째 대화");
	await row("두 번째 대화").click();
	// AI-ADM-31.2
	await expect.poll(threadText).toContain("두 번째 대화 응답");
	// AI-ADM-31.1
	expect(ai.get.mock.calls.map(([input]) => input)).toEqual([{ id: "conv-2" }]);
});

test("AI-ADM-32 에이전트 페이지에서 확인 창을 거쳐 대화를 삭제할 수 있다", async () => {
	const ai = two("첫 번째 대화", "두 번째 대화");
	await row("두 번째 대화").click();
	await askDelete("두 번째 대화");
	// AI-ADM-32.1
	expect(ai.remove).not.toHaveBeenCalled();
	await confirmDelete().click();
	// AI-ADM-32.2
	await expect.poll(() => ai.remove.mock.calls).toEqual([[{ id: "conv-2" }]]);
	// AI-ADM-32.3
	await expect.poll(titles).toEqual(["첫 번째 대화"]);
	// AI-ADM-32.4
	await expect.poll(() => page.getByText("무엇을 함께 작업할까요?").element()).toBeVisible();
	// AI-ADM-32.4
	expect(document.querySelectorAll('[aria-current="true"]')).toHaveLength(0);
});

test("AI-ADM-36 응답이 흐르는 중인 대화는 삭제할 수 없다", async () => {
	const ai = two("첫 번째 대화", "두 번째 대화");
	await row("첫 번째 대화").click();
	await send("더 알려 줘");
	(await runAt(ai, 1)).text("흘러드는 중");
	// AI-ADM-36.1
	await expect.poll(() => deleteButton("첫 번째 대화").element()).toBeDisabled();
	(deleteButton("첫 번째 대화").element() as HTMLButtonElement).click();
	await settle();
	// AI-ADM-36.2
	expect(ai.remove).not.toHaveBeenCalled();
	// AI-ADM-36.2
	expect(page.getByRole("alertdialog").elements()).toHaveLength(0);
});

test("AI-ADM-37 대화 삭제 중 중복 요청을 막고 충돌로 실패해도 목록을 유지한 채 다시 삭제할 수 있다", async () => {
	const ai = two("삭제할 대화", "남을 대화");
	const deleting = deferred<void>();
	ai.remove.mockReturnValueOnce(deleting.promise);
	await askDelete("삭제할 대화");
	const confirm = confirmDelete().element() as HTMLButtonElement;
	confirm.click();
	confirm.click();
	await settle();
	// AI-ADM-37.1
	expect(ai.remove).toHaveBeenCalledTimes(1);
	deleting.reject(failure(409, "CONFLICT"));
	// AI-ADM-37.2
	await expect.poll(alertText).toContain("앞선 작업이 아직 끝나지 않았어요");
	// AI-ADM-37.3
	expect(titles()).toEqual(["삭제할 대화", "남을 대화"]);
	await askDelete("삭제할 대화");
	await confirmDelete().click();
	// AI-ADM-37.4
	await expect.poll(titles).toEqual(["남을 대화"]);
});

test("AI-ADM-38 다른 대화 삭제 응답을 기다리는 동안 새로 선택한 대화는 삭제 완료 뒤에도 유지된다", async () => {
	const ai = two("대화 1", "대화 2");
	const deleting = deferred<void>();
	ai.remove.mockReturnValueOnce(deleting.promise);
	await row("대화 1").click();
	await askDelete("대화 1");
	await confirmDelete().click();
	await vi.waitUntil(() => page.getByRole("alertdialog").elements().length === 0);
	await row("대화 2").click();
	await page.getByText("대화 2 응답").findElement();
	deleting.resolve();
	// AI-ADM-38.1
	await expect.poll(titles).toEqual(["대화 2"]);
	// AI-ADM-38.2
	expect(row("대화 2").element()).toHaveAttribute("aria-current", "true");
	// AI-ADM-38.2
	expect(threadText()).toContain("대화 2 응답");
});

test("AI-ADM-44 대화 목록을 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다", async () => {
	const ai = fakeAi({ conversations: [chat("conv-1", "복구된 대화")] });
	ai.list.mockRejectedValueOnce(failure(500, "INTERNAL_ERROR"));
	open(pluginOf(ai), "agent");
	// AI-ADM-44.1
	await expect.poll(alertText).toContain("대화 목록을 불러오지 못했어요");
	// AI-ADM-44.2
	expect(
		page.getByRole("region", { name: "지난 대화" }).getByRole("button", { name: "다시 시도" }).element(),
	).toBeVisible();
	await button("다시 시도").click();
	// AI-ADM-44.3
	await expect.poll(titles).toEqual(["복구된 대화"]);
});
