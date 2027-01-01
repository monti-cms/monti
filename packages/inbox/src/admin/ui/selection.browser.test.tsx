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
} from "./__test__/harness.tsx";

// 조각 여럿을 골라 오른쪽 패널에서 한꺼번에 다룬다.

const panel = (count: number) => page.getByRole("region", { name: `${count}개 선택` });
/** 패널에 선 조각들의 이름을 합칠 차례대로. */
const order = () =>
	page
		.getByRole("button", { name: / 위로$/ })
		.elements()
		.map((element) => element.getAttribute("aria-label")?.replace(" 위로", ""));

async function pickTwo() {
	await button("첫째 선택").click();
	await card("둘째").click();
	await panel(2).hover();
}

it("INB-ADM-19 고른 차례를 바꿔 초안으로 합치고 빠진 것을 읽은 뒤 초안을 연다", async () => {
	const inbox = fakeInbox(notes("첫째", "둘째", "셋째"), [
		{ kind: "dropped_reference", item_id: "item-1", path: "body", refId: "gone" },
	]);
	const { navigate } = openInbox(inbox);
	await button("첫째 선택").click();
	await card("둘째").click();
	// INB-ADM-19.1
	await expect.poll(() => shown(panel(2))).toBe(true);
	// INB-ADM-19.1
	expect(order()).toEqual(["첫째", "둘째"]);
	// INB-ADM-19.1
	expect(detail().elements()).toEqual([]);

	await button("둘째 위로").click();
	await button("초안으로 만들기").click();
	// INB-ADM-19.2
	await expect
		.poll(() => inbox.promote.mock.calls.map(([input]) => input))
		.toEqual([{ ids: ["item-2", "item-1"], collection: "posts", locale: "ko" }]);
	// INB-ADM-19.3
	await expect.poll(() => shown(confirmation().getByText("휴지통에 있는 파일을 뺐어요"))).toBe(true);
	// INB-ADM-19.3
	expect(navigate).not.toHaveBeenCalled();
	await button("초안 열기").click();
	// INB-ADM-19.3
	expect(navigate.mock.lastCall).toEqual([`/c/posts/${DRAFT_ENTRY}?locale=ko`]);
});

it("INB-ADM-20 고른 것을 Escape로 풀고 한꺼번에 보관하거나 확인한 뒤 삭제한다", async () => {
	const inbox = fakeInbox(notes("첫째", "둘째"));
	openInbox(inbox);
	await pickTwo();
	await userEvent.keyboard("{Escape}");
	// INB-ADM-20.1
	await expect.poll(() => panel(2).query()).toBeNull();
	// INB-ADM-20.1
	expect(page.getByRole("img", { name: /번째로 선택됨/ }).elements()).toEqual([]);

	await pickTwo();
	await button("일괄 보관").click();
	// INB-ADM-20.2
	await expect
		.poll(() => inbox.update.mock.calls.map(([input]) => input))
		.toEqual([{ ids: ["item-1", "item-2"], status: "archived" }]);
	// INB-ADM-20.2
	await expect.poll(() => panel(2).query()).toBeNull();

	await page.getByRole("radio", { name: "보관됨" }).click();
	await pickTwo();
	await button("일괄 삭제").click();
	await confirmation().getByText("2개를 삭제할까요?").hover();
	// INB-ADM-20.3
	expect(inbox.delete).not.toHaveBeenCalled();
	await confirmation().getByRole("button", { name: "삭제" }).click();
	// INB-ADM-20.3
	await expect.poll(() => inbox.delete.mock.calls.map(([input]) => input)).toEqual([{ ids: ["item-1", "item-2"] }]);
	// INB-ADM-20.3
	await expect.poll(() => panel(2).query()).toBeNull();
});

it("INB-ADM-21 초안을 만드는 동안 다시 누를 수 없고 실패하면 고른 것을 남긴다", async () => {
	const inbox = fakeInbox(notes("첫째", "둘째"));
	const held = heldFailure("INTERNAL_ERROR");
	inbox.promote.mockImplementationOnce(held.answer);
	openInbox(inbox);
	await pickTwo();
	const promote = button("초안으로 만들기").element() as HTMLButtonElement;
	promote.click();
	promote.click();
	// INB-ADM-21.1
	await expect.poll(() => promote?.matches(":disabled")).toBe(true);
	held.fail();
	// INB-ADM-21.2
	await expect.poll(() => shown(page.getByText("초안을 만들지 못했어요"))).toBe(true);
	// INB-ADM-21.1
	expect(inbox.promote).toHaveBeenCalledOnce();
	// INB-ADM-21.2
	expect(order()).toEqual(["첫째", "둘째"]);
});
