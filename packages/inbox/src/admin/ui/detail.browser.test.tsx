import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createMemoryClient } from "../../../../admin/src/shared/api/memory-client.ts";
import { doc, stored } from "../../../dev/memory-store.ts";
import inboxAdmin from "../index.ts";
import {
	button,
	card,
	confirmation,
	DRAFT_ENTRY,
	detail,
	dropFile,
	failure,
	fakeInbox,
	goTo,
	notes,
	openInbox,
	pickTags,
	readHook,
	sampleFile,
	shown,
	spyOn,
	trayButton,
	trayPanel,
	typedIn,
} from "./__test__/harness.tsx";

// 조각 하나를 열어 읽고 고치는 창.

const body = () => detail().getByRole("textbox", { name: "본문" });
const title = () => detail().getByRole("textbox", { name: "제목" });

/** 조각 하나와 그것만 든 인박스. */
function oneNote(name: string) {
	const row = stored({ id: "item-1", title: name });
	return [row, fakeInbox([row])] as const;
}

it("INB-ADM-12 카드를 누르면 상세 창이 열리고 고친 제목 · 태그와 본문에 놓은 이미지를 저장한다", async () => {
	const client = createMemoryClient();
	const { id: folderId } = await client.folders.create({ scope: "media", name: "inbox", parent_id: null });
	const register = spyOn(client, "media", "create");
	const entry = client.getSnapshot().entries.find((item) => item.collection === "posts");
	const row = stored({
		id: "item-1",
		title: "타입 안전",
		link_url: "https://typesafe.ai/jev",
		link_title: "JEV",
		body: doc("처음 본문"),
		tags: ["AI"],
		entries: [{ collection: "posts", entry_id: entry?.id ?? "" }],
	});
	const inbox = fakeInbox([row, stored({ title: "다른 조각", tags: ["설계"] })]);
	openInbox(inbox, { client });
	await card("타입 안전").click();

	const source = detail().getByRole("link", { name: /^원문/ });
	// INB-ADM-12.1
	await expect.poll(() => source.query()?.getAttribute("href")).toBe("https://typesafe.ai/jev");
	// INB-ADM-12.1
	expect(source.element().getAttribute("rel")).toBe("noopener noreferrer");
	// INB-ADM-12.1
	expect(inbox.get.mock.calls[0]?.[0]).toEqual({ id: "item-1" });
	// INB-ADM-12.1
	await expect.poll(() => typedIn(title())).toBe("타입 안전");
	// INB-ADM-12.1
	await expect.poll(() => body().query()?.textContent).toBe("처음 본문");
	// INB-ADM-12.1
	await expect.poll(() => shown(detail().getByText("AI", { exact: true }))).toBe(true);
	// INB-ADM-12.1
	await expect
		.poll(() => detail().getByRole("region", { name: "연결된 글" }).getByRole("link").query()?.textContent)
		.toBe(String(entry?.fields.title));

	await title().fill("고친 제목");
	await pickTags("설계", "새 태그");
	const options = page.getByRole("listbox", { name: "태그" });
	// INB-ADM-12.4
	expect(shown(options)).toBe(true);
	await userEvent.keyboard("{Escape}");
	// INB-ADM-12.4
	await expect.poll(() => [shown(options), shown(title()), shown(confirmation())]).toEqual([false, true, false]);
	dropFile(body().element().querySelector("p") as Element, sampleFile("idea.png", "image/png"));
	// INB-ADM-12.2
	await expect.poll(() => register.mock.calls[0]?.[0]).toMatchObject({ folder_id: folderId });
	await vi.waitFor(() => {
		if (!body().element().querySelector("[data-monti-image] img")) throw new Error("이미지가 아직 본문에 없다");
	});

	const before = inbox.update.mock.calls.length;
	const expected = row.updated_at.toISOString();
	await button("저장").click();
	await vi.waitFor(() => {
		if (inbox.update.mock.calls.length === before) throw new Error("아직 저장하지 않았다");
	});
	// INB-ADM-12.3
	expect(inbox.update.mock.calls[before]?.[0]).toMatchObject({ id: "item-1", expected_updated_at: expected });
	// INB-ADM-12.3
	expect([row.title, row.tags, row.body?.blocks.some((block) => block.type === "image")]).toEqual([
		"고친 제목",
		["AI", "설계", "새 태그"],
		true,
	]);
	const renewed = row.updated_at.toISOString();
	await title().fill("한 번 더");
	await button("저장").click();
	// INB-ADM-12.3
	await expect
		.poll(() => inbox.update.mock.lastCall?.[0])
		.toMatchObject({ title: "한 번 더", expected_updated_at: renewed });
});

it("INB-ADM-13 자동 저장이 돌려준 수정 시각으로 뒤이은 보관이 나간다", async () => {
	const [row, inbox] = oneNote("초고");
	openInbox(inbox);
	await card("초고").click();
	const first = row.updated_at.toISOString();
	await title().fill("다듬은 제목");

	// INB-ADM-13.1
	await expect
		.poll(() => inbox.update.mock.calls.map(([input]) => input), { timeout: 4000 })
		.toEqual([{ id: "item-1", title: "다듬은 제목", expected_updated_at: first }]);
	// INB-ADM-13.1
	await expect.poll(() => shown(detail().getByText("저장했어요"))).toBe(true);

	const renewed = row.updated_at.toISOString();
	await button("보관").click();
	// INB-ADM-13.2
	await expect
		.poll(() => inbox.update.mock.calls[1]?.[0])
		.toEqual({ id: "item-1", status: "archived", expected_updated_at: renewed });
});

it("INB-ADM-14 상세 창에서 조각을 보관하고 보관한 조각을 되돌린다", async () => {
	const at = new Date(Date.UTC(2027, 0, 1)).toISOString();
	const inbox = fakeInbox([
		stored({ id: "fresh", title: "새 조각" }),
		stored({ id: "old", title: "옛 조각", status: "archived" }),
	]);
	openInbox(inbox);
	await card("새 조각").click();
	await button("보관").click();
	// INB-ADM-14.1
	await expect
		.poll(() => inbox.update.mock.calls[0]?.[0])
		.toEqual({ id: "fresh", status: "archived", expected_updated_at: at });

	await goTo("보관됨");
	await card("옛 조각").click();
	await button("복원").click();
	// INB-ADM-14.2
	await expect
		.poll(() => inbox.update.mock.calls[1]?.[0])
		.toEqual({ id: "old", status: "inbox", expected_updated_at: at });
});

it("INB-ADM-15 삭제는 확인한 뒤에만 하고 창에서 담은 조각 하나로 만든 새 글은 바로 열며 자료 패널을 띄운다", async () => {
	const inbox = fakeInbox(notes("버릴 조각", "쓸 조각"));
	const { navigate, openStatusBar } = openInbox(inbox);
	await card("버릴 조각").click();
	await button("삭제").click();
	await confirmation().getByText("이 조각을 삭제할까요?").hover();
	// INB-ADM-15.1
	expect(inbox.delete).not.toHaveBeenCalled();
	await confirmation().getByRole("button", { name: "삭제" }).click();
	// INB-ADM-15.1
	await expect.poll(() => inbox.delete.mock.calls.map(([input]) => input)).toEqual([{ id: "item-1" }]);
	// INB-ADM-15.1
	await expect.poll(() => detail().query()).toBeNull();

	await card("쓸 조각").click();
	await button("초안에 담기").click();
	await button("닫기").click();
	await trayButton().click();
	await trayPanel().getByRole("button", { name: "초안 만들기" }).click();
	const asking = page.getByRole("dialog", { name: "초안 만들기" });
	await asking.getByRole("combobox", { name: "컬렉션" }).click();
	await page.getByRole("option", { name: "글", exact: true }).click();
	await asking.getByRole("combobox", { name: "언어" }).click();
	await page.getByRole("option", { name: "한국어", exact: true }).click();
	await asking.getByRole("button", { name: "만들기", exact: true }).click();
	// INB-ADM-15.2
	await expect
		.poll(() => inbox.promote.mock.calls.map(([input]) => input))
		.toEqual([{ ids: ["item-2"], collection: "posts", locale: "ko", body: { blocks: [] } }]);
	// INB-ADM-15.2
	await expect.poll(() => navigate.mock.lastCall).toEqual([`/c/posts/${DRAFT_ENTRY}?locale=ko`]);
	// INB-ADM-15.2
	expect(openStatusBar).toHaveBeenCalledWith("inbox:references");
});

it("INB-ADM-16 주소로 조각을 바로 열고 미디어의 쓰는 곳에 이름과 자리를 준다", async () => {
	const inbox = fakeInbox([
		stored({ id: "memo", title: "영감 메모" }),
		stored({ id: "shot", body: { blocks: [{ id: "b1", type: "image", attrs: { mediaId: "m1" } }] } }),
	]);
	const { navigate } = openInbox(inbox, { search: "?item=memo" });
	// INB-ADM-16.1
	await expect.poll(() => typedIn(title())).toBe("영감 메모");
	await button("다음 조각").click();
	// INB-ADM-16.3
	await expect.poll(() => navigate.mock.lastCall).toEqual(["/p/inbox/inbox?item=shot", { replace: true }]);

	const use = inboxAdmin.mediaUses?.find(({ kind }) => kind === "inbox");
	if (!use) throw new Error("쓰는 곳이 등록되어 있지 않다");
	const { value } = readHook(inbox, (api) => [
		use.useResolve("memo", api),
		use.useResolve("shot", api),
		use.useResolve("gone", api),
	]);
	// INB-ADM-16.2
	await expect
		.poll(value)
		.toEqual([
			{ label: "영감 메모", to: "/p/inbox/inbox?item=memo" },
			{ label: "이미지", to: "/p/inbox/inbox?item=shot" },
			null,
		]);
});

it("INB-ADM-17 저장하지 않은 변경은 닫기 전에 묻고 먼저 저장된 수정이 있으면 알린다", async () => {
	const [, inbox] = oneNote("초고");
	// 묻는 사이에 자동 저장이 끝나면 물을 것이 없어진다.
	inbox.update.mockImplementation(() => new Promise(() => {}));
	openInbox(inbox);
	await card("초고").click();
	await title().fill("고치던 제목");
	await button("닫기").click();
	// 시험이 느려 자동 저장이 먼저 나갔으면, 창은 그 답을 잠시 기다린 뒤에 묻는다.
	// INB-ADM-17.1
	await expect.poll(() => shown(confirmation()), { timeout: 4000 }).toBe(true);
	await confirmation().getByRole("button", { name: "취소" }).click();
	// INB-ADM-17.1
	await expect.poll(() => confirmation().query()).toBeNull();
	// INB-ADM-17.1
	await expect.poll(() => typedIn(title())).toBe("고치던 제목");
	await button("닫기").click();
	await confirmation().getByRole("button", { name: "나가기" }).click();
	// INB-ADM-17.1
	await expect.poll(() => detail().query()).toBeNull();

	inbox.update.mockRejectedValue(failure("CONFLICT"));
	await card("초고").click();
	await title().fill("늦은 제목");
	await button("저장").click();
	// INB-ADM-17.2
	await expect.poll(() => shown(detail().getByText("다른 곳에서 먼저 고쳤어요"))).toBe(true);
	// INB-ADM-17.2
	await expect.poll(() => typedIn(title())).toBe("늦은 제목");
});

it("INB-ADM-18 읽지 못한 조각은 다시 읽고 사라진 조각은 닫으며 안전하지 않은 주소는 그리지 않는다", async () => {
	const inbox = fakeInbox([
		stored({ id: "flaky", title: "되살아난 조각", body: doc("다시 읽은 본문") }),
		stored({
			id: "unsafe",
			title: "수상한 링크",
			link_url: "javascript:alert(1)",
			link_title: "누르지 마세요",
			link_image: "javascript:alert(2)",
		}),
	]);
	inbox.get.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
	const { visit } = openInbox(inbox, { search: "?item=flaky" });
	// INB-ADM-18.1
	await expect.poll(() => shown(detail().getByText("조각을 불러오지 못했어요"))).toBe(true);
	await button("다시 시도").click();
	// INB-ADM-18.1
	await expect.poll(() => body().query()?.textContent).toBe("다시 읽은 본문");

	visit("?item=gone");
	// INB-ADM-18.1
	await expect.poll(() => shown(detail().getByText("사라진 조각이에요"))).toBe(true);
	await button("닫기").click();
	// INB-ADM-18.1
	await expect.poll(() => detail().query()).toBeNull();

	const unsafe = () => document.querySelectorAll('[href^="javascript:"], [src^="javascript:"]').length;
	await card("수상한 링크").hover();
	// INB-ADM-18.2
	expect(unsafe()).toBe(0);
	await card("수상한 링크").click();
	await detail().getByText("누르지 마세요").hover();
	// INB-ADM-18.2
	expect(unsafe()).toBe(0);
});
