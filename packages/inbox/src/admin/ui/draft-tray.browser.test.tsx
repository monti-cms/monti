import { expect, it, vi } from "vitest";
import { type Locator, page } from "vitest/browser";
import { doc, stored } from "../../../dev/memory-store.ts";
import {
	button,
	card,
	confirmation,
	detail,
	emptyNotice,
	fakeInbox,
	goTo,
	notes,
	offCenter,
	openInbox,
	searchBox,
	shown,
	trayButton,
	trayPanel,
} from "./__test__/harness.tsx";

// 초안 바구니: 조각을 읽으며 글감으로 담아 두었다가 한 번에 새 글로 만든다.

const menuItem = (name: string) => page.getByRole("menuitem", { name, exact: true });
const radio = (name: string) => page.getByRole("radio", { name, exact: true });
/** 패널에 담긴 조각들의 이름. */
const kept = () =>
	trayPanel()
		.getByRole("link")
		.elements()
		.map((link) => link.textContent);
/** 단추의 이름. 창이 열려 뒤로 가려진 동안에도 읽는다. */
const trayName = () =>
	page
		.getByRole("button", { name: /^초안 바구니/, includeHidden: true })
		.query()
		?.getAttribute("aria-label");
/** 화면에서 사라질 때까지 기다린다. */
const gone = (target: Locator) =>
	vi.waitFor(() => {
		if (target.query()) throw new Error("아직 화면에 있다");
	});

/** 우클릭 메뉴로 차례대로 담는다. */
async function keep(...titles: string[]) {
	for (const title of titles) {
		await card(title).click({ button: "right" });
		await menuItem("초안에 담기").click();
		await gone(menuItem("초안에 담기"));
	}
}

it("INB-ADM-29 읽던 상세 창에서 조각을 초안에 담고 다시 뺀다", async () => {
	openInbox(fakeInbox(notes("첫째")));
	await card("첫째").click();
	const toggle = detail().getByRole("button", { name: "초안에 담기" });
	await toggle.click();
	// INB-ADM-29.1
	await expect.poll(() => toggle.query()?.getAttribute("aria-pressed")).toBe("true");
	await button("닫기").click();
	// INB-ADM-29.1
	await expect.poll(trayName).toBe("초안 바구니 1");
	// INB-ADM-29.2
	expect(shown(page.getByRole("article").getByText("담김"))).toBe(true);
	await radio("리스트").click();
	// INB-ADM-29.2
	await expect.poll(() => shown(page.getByRole("row").getByText("담김"))).toBe(true);

	await card("첫째").click();
	await toggle.click();
	// INB-ADM-29.3
	await expect.poll(() => toggle.query()?.getAttribute("aria-pressed")).toBe("false");
	// INB-ADM-29.3
	expect(page.getByText("담김").elements()).toEqual([]);
});

it("INB-ADM-30 우클릭으로 담은 조각을 바구니 패널에서 열어 보고 빼거나 모두 비운다", async () => {
	openInbox(fakeInbox(notes("첫째", "둘째", "셋째")));
	await keep("둘째", "첫째", "셋째");
	await trayButton().click();
	// INB-ADM-30.1
	await expect.poll(kept).toEqual(["둘째", "첫째", "셋째"]);

	await trayPanel().getByRole("link", { name: "첫째" }).click();
	// INB-ADM-30.2
	await expect.poll(() => shown(page.getByRole("dialog", { name: "첫째" }))).toBe(true);
	await detail().getByRole("button", { name: "닫기" }).click();

	await trayPanel().getByRole("button", { name: "첫째 빼기" }).click();
	// INB-ADM-30.3
	await expect.poll(kept).toEqual(["둘째", "셋째"]);
	await card("둘째").first().click({ button: "right" });
	await menuItem("초안에서 빼기").click();
	// INB-ADM-30.3
	await expect.poll(kept).toEqual(["셋째"]);

	const clear = trayPanel().getByRole("button", { name: "비우기" });
	const [emptying, making] = [clear, trayPanel().getByRole("button", { name: "초안 만들기" })].map((target) =>
		target.element().getBoundingClientRect(),
	);
	// INB-ADM-30.5
	expect([emptying.top === making.top, emptying.right < making.left]).toEqual([true, true]);
	await clear.click();
	// INB-ADM-30.4
	await expect.poll(() => shown(trayPanel().getByText("담은 조각이 없어요"))).toBe(true);
	// INB-ADM-30.4
	expect(offCenter(emptyNotice("담은 조각이 없어요"))).toEqual([0, 0]);
});

it("INB-ADM-31 보관됨 · 검색 · 보기를 바꾸거나 다른 화면에 다녀와도 담은 조각이 남는다", async () => {
	const inbox = fakeInbox([stored({ title: "새 조각" }), stored({ title: "옛 조각", status: "archived" })]);
	const { revisit } = openInbox(inbox);
	await keep("새 조각");
	await goTo("보관됨");
	await keep("옛 조각");
	await radio("리스트").click();
	await searchBox().fill("없는 말");
	await page.getByText("찾는 조각이 없어요").hover();
	await trayButton().click();
	// INB-ADM-31.1
	await expect.poll(kept).toEqual(["새 조각", "옛 조각"]);

	revisit();
	await gone(trayPanel());
	// INB-ADM-31.2
	await expect.poll(trayName).toBe("초안 바구니 2");
});

it("INB-ADM-32 영구 삭제한 조각은 바구니에서도 빠지고 보관한 조각은 남는다", async () => {
	const inbox = fakeInbox(notes("하나", "둘", "셋", "넷"));
	const read = inbox.list.getMockImplementation();
	if (!read) throw new Error("목록을 읽는 작업이 없다");
	openInbox(inbox);
	await keep("하나", "둘", "셋", "넷");
	const confirm = () => confirmation().getByRole("button", { name: "삭제" }).click();

	await card("하나").click();
	await button("삭제").click();
	await confirm();
	// INB-ADM-32.1
	await expect.poll(trayName).toBe("초안 바구니 3");

	await card("둘").click({ button: "right" });
	await menuItem("삭제").click();
	const answering = Promise.withResolvers<void>();
	inbox.list.mockImplementation(async (input) => {
		await answering.promise;
		return read(input);
	});
	await confirm();
	// INB-ADM-32.1
	await expect.poll(trayName).toBe("초안 바구니 2");
	// INB-ADM-32.3
	await expect.poll(() => card("둘").query()).toBeNull();
	answering.resolve();

	await page.getByRole("checkbox", { name: "셋 선택" }).click();
	await button("일괄 삭제").click();
	await confirm();
	// INB-ADM-32.1
	await expect.poll(trayName).toBe("초안 바구니 1");

	await card("넷").click({ button: "right" });
	await menuItem("보관").click();
	await gone(card("넷"));
	// INB-ADM-32.2
	expect(trayName()).toBe("초안 바구니 1");
});

it("INB-ADM-33 조각 하나의 본문으로 초안을 시작하고 초안을 만들면 바구니를 비운다", async () => {
	const longUrl = `https://example.com/${"a".repeat(230)}`;
	const inbox = fakeInbox(
		[
			stored({ title: "본문 있는 조각", body: doc("쓸 말") }),
			stored({ link_url: "https://example.com/", link_title: "링크뿐", body: doc("https://example.com/") }),
			stored({ link_url: longUrl, link_title: "긴 주소", body: doc(longUrl, "꼭 옮길 메모") }),
		],
		[{ kind: "dropped_reference", item_id: "item-1", path: "body", refId: "gone" }],
	);
	openInbox(inbox);
	const make = async () => {
		await trayPanel().getByRole("button", { name: "초안 만들기" }).click();
		const asking = page.getByRole("dialog", { name: "초안 만들기" });
		await asking.getByRole("checkbox", { name: "본문 내용을 초안에 담아 시작" }).click();
		await asking.getByRole("button", { name: "만들기", exact: true }).click();
	};
	await keep("본문 있는 조각");
	await trayButton().click();
	await make();
	await confirmation().getByText("휴지통에 있는 파일을 뺐어요").hover();
	// INB-ADM-33.1
	expect(inbox.promote.mock.lastCall?.[0]).not.toHaveProperty("body");
	// INB-ADM-33.2
	expect(trayName()).toBe("초안 바구니 1");
	await confirmation().getByRole("button", { name: "닫기" }).click();
	// INB-ADM-33.2
	await expect.poll(kept).toEqual([]);

	inbox.promote.mockResolvedValueOnce({ entry: { id: "plain", collection: "posts" }, items: [], warnings: [] });
	await keep("본문 있는 조각");
	await make();
	// INB-ADM-33.3
	await expect.poll(kept).toEqual([]);

	await keep("링크뿐");
	await trayPanel().getByRole("button", { name: "초안 만들기" }).click();
	const asking = page.getByRole("dialog", { name: "초안 만들기" });
	await asking.getByRole("button", { name: "만들기", exact: true }).hover();
	// INB-ADM-33.4
	expect(asking.getByRole("checkbox").elements()).toEqual([]);
	await asking.getByRole("button", { name: "닫기" }).click();

	await trayPanel().getByRole("button", { name: "비우기" }).click();
	await keep("꼭 옮길 메모");
	await trayPanel().getByRole("button", { name: "초안 만들기" }).click();
	// INB-ADM-33.5
	await expect.poll(() => shown(asking.getByRole("checkbox", { name: "본문 내용을 초안에 담아 시작" }))).toBe(true);
});

it("INB-ADM-34 50개를 넘겨 담으면 앞의 50개만 담고 알리며 나머지는 고른 채로 남긴다", async () => {
	const inbox = fakeInbox(notes(...Array.from({ length: 51 }, (_, index) => `조각 ${index + 1}`)));
	const all = await inbox.list({ limit: 51 });
	inbox.list.mockResolvedValue(all);
	openInbox(inbox);
	await card("조각 51").hover();
	for (let index = 1; index <= 51; index += 1) {
		(page.getByRole("checkbox", { name: `조각 ${index} 선택`, exact: true }).element() as HTMLElement).click();
	}
	await page.getByRole("toolbar").getByRole("button", { name: "초안에 담기" }).click();
	// INB-ADM-34.1
	await expect.poll(trayName).toBe("초안 바구니 50");
	// INB-ADM-34.1
	await expect.poll(() => shown(page.getByText("초안에는 50개까지 담을 수 있어요"))).toBe(true);
	// INB-ADM-34.2
	expect(page.getByRole("checkbox", { checked: true }).element().getAttribute("aria-label")).toBe("조각 51 선택");
	await card("조각 51").click();
	await detail().getByRole("button", { name: "초안에 담기" }).click();
	// INB-ADM-34.1
	await expect.poll(() => shown(detail().getByText("초안에는 50개까지 담을 수 있어요"))).toBe(true);
});
