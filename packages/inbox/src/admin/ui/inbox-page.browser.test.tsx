import { expect, it } from "vitest";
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
		stored({ title: "시스템 그림", tags: ["설계"] }),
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

	await radio("보관됨").click();
	// INB-ADM-3.3
	await expect.poll(() => inbox.list.mock.lastCall?.[0]).toMatchObject({ status: "archived" });
	// INB-ADM-3.3
	await expect.poll(() => inbox.tags.mock.lastCall?.[0]).toEqual({ status: "archived" });
});

it("INB-ADM-4 관리자 언어가 영어면 상태와 보기 방식도 영어다", async () => {
	openInbox(fakeInbox(notes("Note")), { language: "en" });
	// INB-ADM-4.1
	await expect.poll(() => shown(radio("Inbox"))).toBe(true);
	// INB-ADM-4.1
	await expect.poll(() => shown(radio("Archived"))).toBe(true);
	// INB-ADM-4.1
	await expect.poll(() => shown(radio("List"))).toBe(true);
	// INB-ADM-4.1
	await expect.poll(() => shown(radio("Masonry"))).toBe(true);
});

it("INB-ADM-40 카드는 링크를 제목과 도메인으로 보이고 본문에 남긴 주소는 다시 보이지 않는다", async () => {
	const url = "https://typesafe.ai/jev";
	const scrap = (title: string, text: string) =>
		stored({ link_url: url, link_title: title, body: { blocks: captureParagraphs(text, url) } });
	openInbox(fakeInbox([scrap("주소뿐", url), scrap("붙은 링크", `${url}\n읽고 정리하기`)]));
	const lines = (name: string) =>
		(page.getByRole("article").filter({ hasText: name }).query() as HTMLElement | null)?.innerText.split(/\n+/);
	// INB-ADM-40.1
	await expect.poll(() => lines("주소뿐")).toEqual(["주소뿐", "typesafe.ai"]);
	// INB-ADM-40.2
	expect(lines("붙은 링크")).toEqual(["읽고 정리하기", "붙은 링크", "typesafe.ai"]);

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
