import { expect, it } from "vitest";
import { page } from "vitest/browser";
import { stored } from "../../../dev/memory-store.ts";
import { button, card, detail, fakeInbox, notes, openInbox } from "./__test__/harness.tsx";

// 자주 보는 조각을 위로 고정해 `고정됨`과 `기타`로 나눠 보는 일.

const pinButton = { name: "상단 고정", exact: true };
const menuItem = (name: string) => page.getByRole("menuitem", { name, exact: true });
const radio = (name: string) => page.getByRole("radio", { name, exact: true });
const linksIn = (elements: Element[]) => elements.map((element) => element.querySelector("a")?.textContent);
/** 카드 보기의 묶음 하나에 선 조각들의 이름. */
const cardsIn = (group: string) =>
	linksIn(page.getByRole("region", { name: group, exact: true }).getByRole("article").elements());
/** 리스트 보기의 묶음 이름과 조각 이름을 위에서부터. */
const rows = () =>
	page
		.getByRole("row")
		.elements()
		.slice(1)
		.map((row) => row.querySelector("a")?.textContent ?? row.textContent);

it("INB-ADM-41 조각을 위로 고정해 따로 모아 보고 보관하면 고정이 풀린다", async () => {
	openInbox(fakeInbox([...notes("첫째", "둘째", "셋째"), stored({ title: "옛 조각", status: "archived" })]));
	await card("셋째").hover();
	// INB-ADM-41.1
	expect([cardsIn("고정됨"), cardsIn("기타")]).toEqual([[], []]);
	await page.getByRole("article").filter({ hasText: "셋째" }).getByRole("button", pinButton).click();
	// INB-ADM-41.1
	await expect.poll(() => [cardsIn("고정됨"), cardsIn("기타")]).toEqual([["셋째"], ["첫째", "둘째"]]);

	await card("둘째").click();
	const toggle = detail().getByRole("button", pinButton);
	await toggle.click();
	// INB-ADM-41.2
	await expect.poll(() => toggle.query()?.getAttribute("aria-pressed")).toBe("true");
	await button("닫기").click();
	// INB-ADM-41.2
	await expect.poll(() => cardsIn("고정됨")).toEqual(["둘째", "셋째"]);

	await radio("리스트").click();
	// INB-ADM-41.3
	await expect.poll(rows).toEqual(["고정됨", "둘째", "셋째", "기타", "첫째"]);
	await card("둘째").click({ button: "right" });
	await menuItem("고정 해제").click();
	// INB-ADM-41.3
	await expect.poll(rows).toEqual(["고정됨", "셋째", "기타", "첫째", "둘째"]);

	await card("셋째").click({ button: "right" });
	await menuItem("보관").click();
	// INB-ADM-41.4
	await expect.poll(rows).toEqual(["첫째", "둘째"]);
	await radio("보관됨").click();
	// INB-ADM-41.4
	await expect.poll(() => rows().toSorted()).toEqual(["셋째", "옛 조각"]);
	await radio("메이슨리").click();
	await card("셋째").click({ button: "right" });
	await menuItem("복원").hover();
	// INB-ADM-41.4
	expect([
		cardsIn("고정됨"),
		menuItem("상단 고정").elements(),
		menuItem("고정 해제").elements(),
		page.getByRole("button", { ...pinButton, includeHidden: true }).elements(),
	]).toEqual([[], [], [], []]);
});
