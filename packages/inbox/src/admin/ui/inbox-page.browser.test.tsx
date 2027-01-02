import { expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { doc, stored } from "../../../dev/memory-store.ts";
import inboxAdmin from "../index.ts";
import { captureParagraphs } from "../model/capture.ts";
import {
	button,
	card,
	detail,
	failure,
	fakeInbox,
	goTo,
	notes,
	openInbox,
	readHook,
	searchBox,
	shown,
	typedIn,
} from "./__test__/harness.tsx";

// 인박스 페이지: 배지 · 목록 · 보기 방식 · 좁히기.

const radio = (name: string) => page.getByRole("radio", { name, exact: true });
/** 지금까지 목록을 읽은 조건들. */
const listed = (inbox: ReturnType<typeof fakeInbox>) => inbox.list.mock.calls.map(([input]) => input);

it("INB-ADM-1 사이드바 배지는 미보관 조각의 수이고 없으면 숨긴다", async () => {
	const useBadge = inboxAdmin.pages?.[0]?.useBadge;
	if (!useBadge) throw new Error("배지가 등록되어 있지 않다");
	const rows = [...notes("하나", "둘", "셋", "넷"), stored({ title: "보관한 것", status: "archived" })];
	const { value, invalidate } = readHook(fakeInbox(rows), useBadge);
	// INB-ADM-1.1
	await expect.poll(value).toBe(4);

	for (const row of rows) row.status = "archived";
	await invalidate("inbox");
	// INB-ADM-1.2
	await expect.poll(value).toBeUndefined();
});

it("INB-ADM-2 목록과 태그를 불러와 두 보기로 보고 끝까지 이어 불러온다", async () => {
	const rows = notes(...Array.from({ length: 25 }, (_, index) => `조각 ${index + 1}`));
	rows.forEach((row, index) => {
		row.tags = [index % 2 === 0 ? "설계" : "AI"];
	});
	const inbox = fakeInbox(rows);
	openInbox(inbox);
	// INB-ADM-2.1
	await expect.poll(() => listed(inbox)[0]).toEqual({ status: "inbox", limit: 20, offset: 0 });
	// INB-ADM-2.1
	await expect.poll(() => inbox.tags.mock.calls[0]?.[0]).toEqual({ status: "inbox" });
	// INB-ADM-2.1
	await expect.poll(() => document.querySelector('[data-view="masonry"] article')?.textContent).toContain("조각 1");

	await radio("리스트").click();
	// INB-ADM-2.2
	await expect.poll(() => shown(page.getByRole("table", { name: "인박스" }))).toBe(true);
	// INB-ADM-2.2
	expect(document.querySelector('[data-view="masonry"]')).toBeNull();
	// INB-ADM-2.2
	expect(localStorage.getItem("monti.inbox.view")).toBe("list");

	card("조각 20").element().scrollIntoView();
	// INB-ADM-2.3
	await expect.poll(() => listed(inbox)).toContainEqual({ status: "inbox", limit: 20, offset: 20 });
	// INB-ADM-2.3
	await expect.poll(() => page.getByRole("link", { name: /^조각 \d+$/ }).elements().length).toBe(25);
});

it("INB-ADM-3 태그 · 검색 · 상태로 목록을 좁힌다", async () => {
	const inbox = fakeInbox([
		stored({ title: "시스템 그림", tags: ["설계"], pinned_at: new Date(Date.UTC(2027, 0, 1)) }),
		stored({ title: "다른 것", tags: ["AI"] }),
		stored({ title: "지난 것", status: "archived" }),
	]);
	openInbox(inbox);
	await button("태그 필터").click();
	await page.getByRole("checkbox", { name: /^설계/ }).click();
	await page.getByRole("checkbox", { name: /^AI/ }).click();
	// INB-ADM-3.1
	await expect
		.poll(() => inbox.list.mock.lastCall?.[0])
		.toEqual({ status: "inbox", tags: ["설계", "AI"], limit: 20, offset: 0 });

	await searchBox().fill("시스템");
	// INB-ADM-3.2
	await expect.poll(() => inbox.list.mock.lastCall?.[0]).toMatchObject({ search: "시스템" });

	const read = inbox.list.getMockImplementation();
	const answering = Promise.withResolvers<void>();
	inbox.list.mockImplementation(async (input) => {
		await answering.promise;
		return read?.(input) ?? { items: [], total: 0 };
	});
	await card("시스템 그림").hover();
	await goTo("보관됨");
	// INB-ADM-3.3
	await expect.poll(() => page.getByRole("heading", { level: 1 }).query()?.textContent).toBe("보관됨");
	// INB-ADM-3.4
	expect([card("시스템 그림").query(), page.getByText("고정됨").query()]).toEqual([null, null]);
	answering.resolve();
	// INB-ADM-3.3
	await expect.poll(() => inbox.list.mock.lastCall?.[0]).toMatchObject({ status: "archived" });
	// INB-ADM-3.3
	await expect.poll(() => inbox.tags.mock.lastCall?.[0]).toEqual({ status: "archived" });
});

it("INB-ADM-4 관리자 언어가 영어면 상태와 보기 방식도 영어다", async () => {
	openInbox(fakeInbox(notes("Note")), { language: "en" });
	await button("Inbox").click();
	// INB-ADM-4.1
	await expect
		.poll(() =>
			page
				.getByRole("menuitemradio")
				.elements()
				.map((item) => item.textContent),
		)
		.toEqual(["Inbox", "Archived"]);
	// INB-ADM-4.1
	await expect.poll(() => shown(radio("List"))).toBe(true);
	// INB-ADM-4.1
	await expect.poll(() => shown(radio("Masonry"))).toBe(true);
});

it("INB-ADM-40 카드는 링크를 제목과 도메인으로 보이고 본문에 남긴 주소는 다시 보이지 않는다", async () => {
	const url = "https://www.typesafe.ai/jev";
	const scrap = (title: string, link_url: string, memo = "") =>
		stored({
			link_url,
			link_title: title,
			link_site_name: "타입 안전 연구소",
			body: { blocks: captureParagraphs(`${link_url}\n${memo}`, link_url) },
		});
	openInbox(
		fakeInbox([
			scrap("주소뿐", url),
			scrap("붙은 링크", url, "읽고 정리하기"),
			scrap("긴 주소", `${url}/${"a".repeat(230)}`, "꼭 옮길 메모"),
		]),
	);
	const lines = (name: string) =>
		(page.getByRole("article").filter({ hasText: name }).query() as HTMLElement | null)?.innerText.split(/\n+/);
	// INB-ADM-40.1
	await expect.poll(() => lines("주소뿐")).toEqual(["주소뿐", "typesafe.ai"]);
	// INB-ADM-40.2
	expect(lines("붙은 링크")).toEqual(["읽고 정리하기", "붙은 링크", "typesafe.ai"]);
	// INB-ADM-40.4
	expect(lines("긴 주소")).toEqual(["꼭 옮길 메모", "긴 주소", "typesafe.ai"]);
	const tools = page.getByRole("article").filter({ hasText: "주소뿐" }).getByRole("toolbar");
	// INB-ADM-40.5
	expect([...tools.element().querySelectorAll("a, button")].map((each) => each.getAttribute("aria-label"))).toEqual([
		"원문",
		"상단 고정",
	]);

	// 띠는 누름을 아래의 카드 링크로 흘려보내므로 글자가 있는 자리를 누른다.
	await page.getByText("붙은 링크", { exact: true }).click({ force: true });
	// INB-ADM-40.3
	await expect.poll(() => shown(detail().getByText("읽고 정리하기"))).toBe(true);
});

it("INB-ADM-5 목록을 못 읽으면 알리고 다시 읽어 빈 인박스를 안내한다", async () => {
	const inbox = fakeInbox([]);
	inbox.list.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
	openInbox(inbox);
	// INB-ADM-5.1
	await expect.poll(() => shown(page.getByText("인박스를 불러오지 못했어요"))).toBe(true);
	// INB-ADM-5.1
	await expect.poll(() => shown(button("다시 시도"))).toBe(true);

	await button("다시 시도").click();
	// INB-ADM-5.2
	await expect.poll(() => shown(page.getByText("아직 모은 조각이 없어요"))).toBe(true);
});

it("INB-ADM-6 찾은 것이 없으면 빈 인박스와 다르게 안내하고 조건을 지워 되돌린다", async () => {
	openInbox(fakeInbox([stored({ title: "남은 조각", body: doc("본문") })]));
	await card("남은 조각").hover();
	await searchBox().fill("없는키워드");
	// INB-ADM-6.1
	await expect.poll(() => shown(page.getByText("찾는 조각이 없어요"))).toBe(true);
	// INB-ADM-6.1
	await expect.poll(() => shown(button("필터 지우기"))).toBe(true);

	await button("필터 지우기").click();
	// INB-ADM-6.2
	await expect.poll(() => typedIn(searchBox())).toBe("");
	// INB-ADM-6.2
	await expect.poll(() => shown(card("남은 조각"))).toBe(true);
});

it("INB-ADM-55 백그라운드 목록 재조회에 실패해도 기존 목록을 유지한다", async () => {
	const rows = notes("기존 조각");
	const inbox = fakeInbox(rows);
	const { invalidate } = openInbox(inbox);
	await vi.waitFor(() => {
		if (!shown(card("기존 조각"))) throw new Error("아직 기존 조각을 불러오지 않았다");
	});
	inbox.list.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
	await invalidate("inbox");
	// INB-ADM-55.1
	await expect
		.poll(() => [shown(card("기존 조각")), shown(page.getByText("인박스를 불러오지 못했어요"))])
		.toEqual([true, false]);
	rows[0].title = "갱신된 조각";
	await invalidate("inbox");
	// INB-ADM-55.2
	await expect.poll(() => shown(card("갱신된 조각"))).toBe(true);
});
