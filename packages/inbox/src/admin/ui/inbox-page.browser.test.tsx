import { expect, it, vi } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import {
	controlShown,
	overlayTextLayout,
	pointerAt,
	tap,
	withTouchOnly,
} from "../../../../ui/.storybook/gesture-client.ts";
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
		.poll(() => [
			shown(card("기존 조각")),
			shown(page.getByText("인박스를 불러오지 못했어요")),
			shown(page.getByText("최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.")),
			shown(button("다시 시도")),
		])
		.toEqual([true, false, true, true]);
	rows[0].title = "갱신된 조각";
	const before = [inbox.list.mock.calls.length, inbox.tags.mock.calls.length];
	await button("다시 시도").click();
	// INB-ADM-55.2
	await expect
		.poll(() => [
			shown(card("갱신된 조각")),
			shown(card("기존 조각")),
			shown(page.getByText("최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.")),
			inbox.list.mock.calls.length - before[0],
			inbox.tags.mock.calls.length - before[1],
		])
		.toEqual([true, false, false, 1, 0]);

	rows.push(
		...notes(...Array.from({ length: 120 }, (_, i) => `묶음 조각 ${i + 1}`)).map((row, i) => ({
			...row,
			id: `group-${i + 1}`,
		})),
	);
	await radio("리스트").click();
	await invalidate("inbox");
	await vi.waitFor(() => {
		if (!shown(card("갱신된 조각")) || !document.querySelector('[data-slot="load-more"]:not([aria-busy="true"])'))
			throw new Error("이어 읽을 목록 대기");
	});
	const scroller = document
		.querySelector('[data-slot="load-more"]')
		?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
	if (!scroller) throw new Error("스크롤 칸이 없다");
	scroller.scrollTop = 0;
	await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
	const displayed = () =>
		page
			.getByRole("link", { name: /묶음 조각/ })
			.elements()
			.map((el) => el.textContent);
	const readyRows = displayed();
	const read = inbox.list.getMockImplementation();
	if (!read) throw new Error("조각 조회가 없다");
	inbox.list.mockImplementation((input) =>
		input?.offset === 0 ? Promise.reject(failure("INTERNAL_ERROR")) : read(input),
	);
	await invalidate("inbox");
	const bottom = await vi.waitFor(() => {
		const area = document.querySelector<HTMLElement>('[data-slot="load-more"]');
		const retry = area?.querySelector("button");
		if (retry?.textContent !== "다시 시도") throw new Error("하단 목록 재조회 안내 대기");
		return { area, retry };
	});
	const reads = inbox.list.mock.calls.length;
	scroller.scrollTop = scroller.scrollHeight;
	await new Promise((resolve) => setTimeout(resolve, 300));
	const kept = displayed().join(",") === readyRows.join(",");
	const paused = inbox.list.mock.calls.length === reads;
	const stale = bottom.area?.textContent?.includes("최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.");
	const buttonRect = bottom.retry.getBoundingClientRect();
	const scrollerRect = scroller.getBoundingClientRect();
	const bottomVisible = buttonRect.top >= scrollerRect.top && buttonRect.bottom <= scrollerRect.bottom;
	inbox.list.mockImplementation(read);
	await userEvent.click(bottom.retry);
	await vi.waitFor(() => {
		if (button("다시 시도").elements().length > 0) throw new Error("목록 재조회 대기");
	});
	scroller.scrollTop = scroller.scrollHeight;
	// INB-ADM-55.3
	await expect
		.poll(() => [
			kept,
			paused,
			stale,
			bottomVisible,
			inbox.list.mock.calls[reads]?.[0]?.offset === 0,
			displayed().length > readyRows.length,
		])
		.toEqual([true, true, true, true, true, true]);
});

it("INB-ADM-57 변경에 성공했지만 목록을 다시 읽지 못하면 읽기만 다시 시도한다", async () => {
	const rows = notes("보관할 조각", "남은 조각");
	const inbox = fakeInbox(rows);
	const original = inbox.update.getMockImplementation();
	const read = inbox.list.getMockImplementation();
	if (!original || !read) throw new Error("조각 작업이 없다");
	let failed = 0;
	inbox.update.mockImplementation(async (input) => {
		const result = await original(input);
		inbox.list.mockImplementation(async (input) => {
			if (input?.limit === 20) {
				failed++;
				throw failure("INTERNAL_ERROR");
			}
			return read(input);
		});
		return result;
	});
	openInbox(inbox);
	await card("보관할 조각").click();
	await button("보관").click();
	await vi.waitFor(() => {
		if (failed === 0 || detail().query()) throw new Error("보관 후 목록 읽기 실패 대기");
	});
	// INB-ADM-57.1
	await expect
		.poll(() => [
			inbox.update.mock.calls.length,
			rows[0].status,
			shown(card("보관할 조각")),
			shown(card("남은 조각")),
			detail().query(),
			shown(page.getByText("최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.")),
			shown(button("다시 시도")),
		])
		.toEqual([1, "archived", true, true, null, true, true]);
	inbox.list.mockImplementation(read);
	const before = [inbox.list.mock.calls.length, inbox.tags.mock.calls.length];
	await button("다시 시도").click();
	// INB-ADM-57.2
	await expect
		.poll(() => [
			inbox.update.mock.calls.length,
			rows[0].status,
			shown(card("보관할 조각")),
			shown(card("남은 조각")),
			shown(page.getByText("최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.")),
			inbox.list.mock.calls.length - before[0],
			inbox.tags.mock.calls.length - before[1],
		])
		.toEqual([1, "archived", false, true, false, 1, 0]);
});

it("INB-ADM-56 터치 화면에서도 조각을 바로 고르거나 고정하고 원문을 열 수 있다", async () => {
	const href = "https://example.test/collected";
	const inbox = fakeInbox([
		stored({
			link_url: href,
			link_title: "터치 조각",
			body: { blocks: captureParagraphs(href, href) },
		}),
		stored({ body: doc("그림 없는 메모") }),
	]);
	openInbox(inbox);
	await withTouchOnly(async () => {
		const choice = page.getByRole("checkbox", { name: "터치 조각 선택" });
		const pin = () =>
			card("터치 조각").query()?.closest("article")?.querySelector<HTMLButtonElement>('button[aria-label="상단 고정"]');
		const source = () => page.getByRole("link", { name: "원문", exact: true });
		// INB-ADM-56.1
		await expect
			.poll(() => [choice.query(), source().query(), pin()].map((control) => !!control && controlShown(control)))
			.toEqual([true, true, true]);
		const textLayouts = () =>
			["터치 조각", "그림 없는 메모"].map((name) => {
				const text = card(name).element();
				const item = text.closest("article") as HTMLElement;
				return overlayTextLayout(text, item, [...item.querySelectorAll('[role="checkbox"], [role="toolbar"]')]);
			});
		await vi.waitFor(() => {
			if (!shown(card("그림 없는 메모"))) throw new Error("아직 메모를 불러오지 않았다");
		});
		const before = textLayouts();
		await tap(pin() as HTMLButtonElement);
		// INB-ADM-56.2
		await expect
			.poll(() => ({
				pinned: pin()?.getAttribute("aria-pressed"),
				group: shown(page.getByText("고정됨", { exact: true })),
			}))
			.toEqual({ pinned: "true", group: true });
		await tap(choice.element());
		// INB-ADM-56.3
		await expect
			.poll(() => ({ picked: choice.element().getAttribute("aria-checked"), dialog: detail().query() }))
			.toEqual({ picked: "true", dialog: null });
		const afterLink = textLayouts();
		await tap(choice.element());
		const memoChoice = page.getByRole("checkbox", { name: "그림 없는 메모 선택" });
		await tap(memoChoice.element());
		await vi.waitFor(() => {
			if (memoChoice.element().getAttribute("aria-checked") !== "true") throw new Error("메모가 아직 선택되지 않았다");
		});
		const afterMemo = textLayouts();
		await tap(memoChoice.element());
		await vi.waitFor(() => {
			if (memoChoice.element().getAttribute("aria-checked") !== "false")
				throw new Error("메모 선택이 아직 해제되지 않았다");
		});
		const afterClear = textLayouts();
		// INB-ADM-56.6
		expect([before, afterLink, afterMemo, afterClear]).toEqual(
			Array.from({ length: 4 }, () => before.map(({ positions }) => ({ clear: true, positions }))),
		);
		await tap(radio("리스트").element());
		// INB-ADM-56.4
		await expect.poll(() => !!source().query() && controlShown(source().element())).toBe(true);
		const link = source().element();
		link.scrollIntoView({ block: "nearest" });
		const opened = await commands.tapTestPopup(pointerAt(link), href);
		// INB-ADM-56.5
		expect({ opened, dialog: detail().query() }).toEqual({ opened: href, dialog: null });
	});
});

it("INB-ADM-59 태그를 다시 읽지 못해도 이전 필터 목록을 유지한다", async () => {
	const failureTitle = "최신 태그를 불러오지 못했어요. 이전 태그를 표시하고 있어요.";
	const results = [];
	const recoveries = [];
	for (const populated of [false, true]) {
		const item = stored({ title: "태그 자료", tags: populated ? ["설계"] : [] });
		const inbox = fakeInbox([item]);
		const opened = openInbox(inbox);
		await button("태그 필터").click();
		const checkbox = page.getByRole("checkbox", { name: /^설계/ });
		const prior = populated ? checkbox : page.getByText("태그가 없어요");
		await prior.findElement();
		if (populated) {
			await checkbox.click();
			await vi.waitUntil(() => inbox.list.mock.lastCall?.[0]?.tags?.includes("설계") === true);
		}
		inbox.tags.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
		await opened.invalidate("inbox");
		await page.getByText(failureTitle).findElement();
		const retry = button("다시 시도");
		await retry.findElement();
		const bounds = retry.element().getBoundingClientRect();
		const visibleRetry =
			shown(retry) &&
			bounds.left >= 0 &&
			bounds.top >= 0 &&
			bounds.right <= document.documentElement.clientWidth &&
			bounds.bottom <= document.documentElement.clientHeight;
		results.push([
			shown(prior),
			visibleRetry,
			!populated || checkbox.element().matches(":checked, [aria-checked=true]"),
		]);
		const before = [inbox.tags.mock.calls.length, inbox.list.mock.calls.length];
		item.tags = populated ? ["설계", "갱신"] : ["갱신"];
		await retry.click();
		await page.getByRole("checkbox", { name: /^갱신/ }).findElement();
		await vi.waitUntil(() => page.getByText(failureTitle).query() === null);
		recoveries.push([
			inbox.tags.mock.calls.length - before[0],
			inbox.list.mock.calls.length - before[1],
			page.getByText(failureTitle).query() === null,
		]);
		opened.close();
	}
	// INB-ADM-59.1
	expect(results).toEqual([
		[true, true, true],
		[true, true, true],
	]);
	// INB-ADM-59.2
	expect(recoveries).toEqual([
		[1, 0, true],
		[1, 0, true],
	]);
});
