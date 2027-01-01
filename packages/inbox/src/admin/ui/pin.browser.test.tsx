import { expect, it } from "vitest";
import { page } from "vitest/browser";
import { stored } from "../../../dev/memory-store.ts";
import {
	button,
	card,
	detail,
	fakeInbox,
	goTo,
	holdUpdate,
	listAnswered,
	notes,
	openInbox,
	shown,
	typedIn,
} from "./__test__/harness.tsx";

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
	await goTo("보관됨");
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

it("INB-ADM-42 내가 누른 고정과 내 편집은 부딪치지 않고 다른 곳에서 먼저 고친 것은 막는다", async () => {
	const rows = notes("첫째", "둘째");
	const inbox = fakeInbox(rows);
	const title = () => detail().getByRole("textbox", { name: "제목" });
	const pin = () => detail().getByRole("button", pinButton);
	const conflict = () => detail().getByText("다른 곳에서 먼저 고쳤어요");
	const at = (index: number) => rows[index] ?? stored();
	/** 다른 사람이 서버에서 바로 고친 것과 같다. */
	const editElsewhere = (name: string) =>
		Object.assign(at(0), { title: name, updated_at: new Date(at(0).updated_at.getTime() + 1) });
	/** 카드에서 첫째를 고정하고, 그 답이 오기 전에 상세 모달을 연다. */
	const openWhilePinning = async (name: string) => {
		const gate = holdUpdate(inbox);
		await card(name).hover();
		await page.getByRole("article").filter({ hasText: name }).getByRole("button", pinButton).click();
		await card(name).click();
		await title().hover();
		return gate;
	};
	openInbox(inbox);

	const pinning = await openWhilePinning("첫째");
	await title().fill("고친 첫째");
	await button("저장").click();
	pinning.resolve();
	// INB-ADM-42.1
	await expect.poll(() => [at(0).title, at(0).pinned_at !== null]).toEqual(["고친 첫째", true]);
	// INB-ADM-42.1
	await expect.poll(() => shown(detail().getByText("저장했어요"))).toBe(true);
	// INB-ADM-42.1
	expect(conflict().query()).toBeNull();

	editElsewhere("남이 고친 첫째");
	await pin().click();
	// INB-ADM-42.3
	await expect.poll(() => shown(conflict())).toBe(true);
	await button("새로 불러오기").click();
	// INB-ADM-42.3
	await expect.poll(() => typedIn(title())).toBe("남이 고친 첫째");
	await pin().click();
	// INB-ADM-42.3
	await expect.poll(() => [at(0).pinned_at, conflict().query()]).toEqual([null, null]);
	await button("닫기").click();

	const clashing = await openWhilePinning("남이 고친 첫째");
	editElsewhere("또 고친 첫째");
	clashing.resolve();
	// INB-ADM-42.2
	await expect.poll(() => at(0).pinned_at !== null).toBe(true);
	await title().fill("덮어쓸 제목");
	await button("저장").click();
	// INB-ADM-42.2
	await expect.poll(() => shown(conflict())).toBe(true);
	// INB-ADM-42.2
	expect(at(0).title).toBe("또 고친 첫째");
	await button("새로 불러오기").click();
	// INB-ADM-42.2
	await expect.poll(() => typedIn(title())).toBe("또 고친 첫째");

	const slow = holdUpdate(inbox);
	await pin().click();
	await button("다음 조각").click();
	// INB-ADM-42.4
	await expect.poll(() => typedIn(title())).toBe("둘째");
	await pin().click();
	// INB-ADM-42.4
	await expect.poll(() => [at(0).pinned_at !== null, at(1).pinned_at !== null]).toEqual([true, true]);
	slow.resolve();
	await listAnswered(inbox, 1);
});
