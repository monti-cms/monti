import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
	button,
	card,
	confirmation,
	DRAFT_ENTRY,
	detail,
	fakeInbox,
	heldFailure,
	notes,
	openInbox,
	shown,
	trayButton,
	trayPanel,
} from "./__test__/harness.tsx";

// 조각 여럿을 체크박스로 골라 하단 일괄 막대에서 한꺼번에 다루고, 초안 바구니에 담아 새 글을 만든다.

const bar = () => page.getByRole("toolbar", { name: "일괄 작업" });
const promoteDialog = () => page.getByRole("dialog", { name: "초안 만들기" });

async function pickTwo() {
	await page.getByRole("checkbox", { name: "첫째 선택" }).click();
	await page.getByRole("checkbox", { name: "둘째 선택" }).click();
	await bar().getByText("2개 선택").hover();
}

/** 고른 둘을 바구니에 담고 바구니를 연다. */
async function keepPicks() {
	await bar().getByRole("button", { name: "초안에 담기" }).click();
	await trayButton().click();
}

/** 고른 둘을 바구니에 담고 초안 만들기 창을 연다. */
async function promotePicks() {
	await keepPicks();
	await trayPanel().getByRole("button", { name: "초안 만들기" }).click();
}

it("INB-ADM-19 체크박스로 고른 여러 카드를 초안에 담아 빈 초안을 만들고 자료 패널을 연다", async () => {
	const inbox = fakeInbox(notes("첫째", "둘째", "셋째"), [
		{ kind: "dropped_reference", item_id: "item-1", path: "body", refId: "gone" },
	]);
	const { navigate, openStatusBar } = openInbox(inbox);
	await pickTwo();
	await card("셋째").click();
	// INB-ADM-19.1
	await expect.poll(() => shown(detail())).toBe(true);
	await button("닫기").click();
	// INB-ADM-19.1
	await expect.poll(() => detail().query()).toBeNull();
	// INB-ADM-19.1
	expect(bar().element().textContent).toContain("2개 선택");

	await card("첫째").click();
	await detail().getByRole("textbox", { name: "제목" }).fill("고친 첫째");
	await button("저장").click();
	await detail().getByText("저장했어요").hover();
	await button("닫기").click();
	await keepPicks();
	// INB-ADM-19.4
	await expect
		.poll(() =>
			trayPanel()
				.getByRole("link")
				.elements()
				.map((link) => link.textContent),
		)
		.toEqual(["고친 첫째", "둘째"]);
	await trayPanel().getByRole("button", { name: "초안 만들기" }).click();
	await promoteDialog().getByRole("button", { name: "만들기", exact: true }).click();
	// INB-ADM-19.2
	await expect
		.poll(() => inbox.promote.mock.calls.map(([input]) => input))
		.toEqual([{ ids: ["item-1", "item-2"], collection: "posts", locale: "ko", body: { blocks: [] } }]);
	// INB-ADM-19.3
	await expect.poll(() => shown(confirmation().getByText("휴지통에 있는 파일을 뺐어요"))).toBe(true);
	// INB-ADM-19.3
	expect(navigate).not.toHaveBeenCalled();
	await button("초안 열기").click();
	// INB-ADM-19.3
	expect(navigate.mock.lastCall).toEqual([`/c/posts/${DRAFT_ENTRY}?locale=ko`]);
	// INB-ADM-19.3
	expect(openStatusBar).toHaveBeenCalledWith("inbox:references");
});

it("INB-ADM-20 고른 것을 Escape로 풀고 하단 막대에서 한꺼번에 보관하거나 확인한 뒤 삭제한다", async () => {
	const inbox = fakeInbox(notes("첫째", "둘째"));
	openInbox(inbox);
	await pickTwo();
	await userEvent.keyboard("{Escape}");
	// INB-ADM-20.1
	await expect.poll(() => bar().query()).toBeNull();
	// INB-ADM-20.1
	expect(page.getByRole("checkbox", { checked: true }).elements()).toEqual([]);

	await pickTwo();
	await bar().getByRole("button", { name: "일괄 보관" }).click();
	// INB-ADM-20.2
	await expect
		.poll(() => inbox.update.mock.calls.map(([input]) => input))
		.toEqual([{ ids: ["item-1", "item-2"], status: "archived" }]);
	// INB-ADM-20.2
	await expect.poll(() => bar().query()).toBeNull();

	await page.getByRole("radio", { name: "보관됨" }).click();
	await pickTwo();
	await bar().getByRole("button", { name: "일괄 삭제" }).click();
	await confirmation().getByText("2개를 삭제할까요?").hover();
	// INB-ADM-20.3
	expect(inbox.delete).not.toHaveBeenCalled();
	await confirmation().getByRole("button", { name: "삭제" }).click();
	// INB-ADM-20.3
	await expect.poll(() => inbox.delete.mock.calls.map(([input]) => input)).toEqual([{ ids: ["item-1", "item-2"] }]);
	// INB-ADM-20.3
	await expect.poll(() => bar().query()).toBeNull();
});

it("INB-ADM-21 초안을 만드는 동안 다시 누를 수 없고 실패하면 담은 것을 남긴다", async () => {
	const inbox = fakeInbox(notes("첫째", "둘째"));
	const held = heldFailure("INTERNAL_ERROR");
	inbox.promote.mockImplementationOnce(held.answer);
	openInbox(inbox);
	await pickTwo();
	await promotePicks();
	const make = promoteDialog().getByRole("button", { name: "만들기", exact: true }).element() as HTMLButtonElement;
	make.click();
	make.click();
	// INB-ADM-21.1
	await expect.poll(() => make?.matches(":disabled")).toBe(true);
	held.fail();
	// INB-ADM-21.2
	await expect.poll(() => shown(promoteDialog().getByText("초안을 만들지 못했어요"))).toBe(true);
	// INB-ADM-21.1
	expect(inbox.promote).toHaveBeenCalledOnce();
	await promoteDialog().getByRole("button", { name: "닫기" }).click();
	// INB-ADM-21.2
	await expect.poll(() => trayPanel().getByRole("listitem").elements().length).toBe(2);
});
