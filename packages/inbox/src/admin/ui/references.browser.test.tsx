import { expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { doc, stored } from "../../../dev/memory-store.ts";
import inboxAdmin from "../index.ts";
import {
	button,
	editorContext,
	failure,
	fakeInbox,
	heldFailure,
	listAnswered,
	openReferences,
	openSlashPicker,
	readHook,
	shown,
} from "./__test__/harness.tsx";

// 글을 쓰면서 꺼내 보는 상태 줄의 `자료`와 본문 `/인박스` 슬래시 명령.

const to = (entry_id: string) => ({ collection: "posts", entry_id });
/** 이름이 `name`인 목록에 선 조각들의 이름. 목록이 없으면 비어 있다. */
const listed = (name: string) =>
	page
		.getByRole("list", { name, exact: true })
		.getByRole("link")
		.elements()
		.map((element) => element.textContent);
const linked = () => listed("자료");
const row = (name: string) => page.getByRole("link", { name, exact: true });
/** 줄을 가리켜야 드러나는 단추를 누른다. */
const rowButton = async (item: string, action: string) => {
	await row(item).hover();
	await button(`${item} ${action}`).click();
};
const menuItem = (name: string) => page.getByRole("menuitem", { name, exact: true });

it("INB-ADM-22 저장된 글에서만 연결한 조각 수를 보이고 글을 옮기면 그 글의 자료로 바뀐다", async () => {
	const item = inboxAdmin.statusBar?.[0];
	if (!item?.useBadge || !item.when) throw new Error("자료 단추가 등록되어 있지 않다");
	const { useBadge, when } = item;
	const inbox = fakeInbox([
		stored({ title: "첫 글 자료", entries: [to("entry-1")] }),
		stored({ title: "둘째 글 자료 가", entries: [to("entry-2")] }),
		stored({ title: "둘째 글 자료 나", entries: [to("entry-2")] }),
	]);
	// INB-ADM-22.1
	expect([
		when(editorContext("entry-1")),
		when(editorContext("new")),
		when({ screen: "list", collection: "posts" }),
	]).toEqual([true, false, false]);
	const badge = readHook(inbox, (api) => useBadge(api, editorContext("entry-1")));
	// INB-ADM-22.1
	await expect.poll(badge.value).toBe(1);
	const none = readHook(inbox, (api) => [useBadge(api, editorContext("entry-9"))]);
	await listAnswered(inbox, 2);
	// INB-ADM-22.1
	expect(none.value()).toEqual([undefined]);

	const { move } = openReferences(inbox, editorContext("entry-1"));
	// INB-ADM-22.2
	await expect.poll(linked).toEqual(["첫 글 자료"]);
	move(editorContext("entry-2"));
	// INB-ADM-22.2
	await expect.poll(() => linked().sort()).toEqual(["둘째 글 자료 가", "둘째 글 자료 나"]);
});

it("INB-ADM-23 자료 패널에서 본문에 넣고 연결을 풀며 인박스에서 찾아 지금 글에 잇는다", async () => {
	const near = stored({
		id: "near",
		title: "이은 조각",
		body: doc("참고 문장"),
		entries: [to("entry-1"), to("entry-2")],
	});
	const far = stored({ id: "far", title: "먼 조각", entries: [to("entry-2")] });
	const inbox = fakeInbox([near, far]);
	const { invalidate, insertBodyBlocks } = openReferences(inbox, editorContext("entry-1"));
	await rowButton("이은 조각", "본문에 넣기");
	// INB-ADM-23.1
	await expect
		.poll(() => insertBodyBlocks.mock.calls[0]?.[0])
		.toEqual([{ id: expect.any(String), type: "paragraph", content: [{ type: "text", text: "참고 문장" }] }]);

	// INB-ADM-23.1
	await expect.poll(() => listed("사용함")).toEqual(["이은 조각"]);
	const before = near.updated_at.toISOString();
	inbox.update.mockClear();
	await rowButton("이은 조각", "더 보기");
	await menuItem("연결 해제").click();
	// INB-ADM-23.1
	await expect
		.poll(() => inbox.update.mock.calls[0]?.[0])
		.toEqual({ id: "near", entries: [to("entry-2")], expected_updated_at: before });

	await button("찾기").click();
	await page.getByRole("searchbox").fill("먼 조각");
	await vi.waitFor(() => {
		if (!shown(button("먼 조각 연결"))) throw new Error("아직 찾지 못했다");
	});
	invalidate.mockClear();
	await button("먼 조각 연결").click();
	// INB-ADM-23.2
	await expect
		.poll(() => inbox.update.mock.calls[1]?.[0])
		.toEqual({
			id: "far",
			entries: [to("entry-2"), to("entry-1")],
			expected_updated_at: new Date(Date.UTC(2027, 0, 1)).toISOString(),
		});
	// INB-ADM-23.2
	await expect.poll(() => invalidate.mock.calls).toContainEqual(["inbox"]);
});

it("INB-ADM-43 자료 패널에서 조각을 열면 이름은 머리에, 글은 본문에, 단추는 바닥에 고정된다", async () => {
	const lines = Array.from({ length: 60 }, (_, index) => `문단 ${index + 1}`);
	const long = stored({
		title: "긴 조각",
		link_url: "https://typesafe.ai/jev",
		link_title: "JEV",
		body: doc(...lines),
		entries: [to("entry-1")],
	});
	const inbox = fakeInbox([long]);
	inbox.get.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
	const { insertBodyBlocks } = openReferences(inbox, editorContext("entry-1"));
	await page.getByRole("link", { name: "긴 조각" }).click();
	const disabled = (name: string) => button(name).query()?.matches(":disabled");
	// INB-ADM-43.1
	await expect.poll(() => shown(page.getByText("조각을 불러오지 못했어요"))).toBe(true);
	// INB-ADM-43.1
	expect([disabled("본문에 넣기"), disabled("복사")]).toEqual([true, true]);

	await button("다시 시도").click();
	const source = page.getByRole("link", { name: /^원문/ });
	// INB-ADM-43.2
	await expect.poll(() => shown(source)).toBe(true);
	// INB-ADM-43.2
	expect(
		page
			.getByText("긴 조각")
			.elements()
			.map((element) => element.closest("h2") !== null),
	).toEqual([true]);
	// INB-ADM-43.2
	expect(source.element().getBoundingClientRect().top).toBeGreaterThan(
		page.getByText("문단 60").element().getBoundingClientRect().bottom,
	);

	source.element().scrollIntoView();
	const panel = page.getByRole("region", { name: "긴 조각" }).element().getBoundingClientRect();
	// INB-ADM-43.3
	await expect.poll(() => source.element().getBoundingClientRect().bottom).toBeLessThan(panel.bottom);
	const floor = ["본문에 넣기", "사용함으로 표시", "복사", "긴 조각 더 보기"].map((name) =>
		button(name).element().getBoundingClientRect(),
	);
	// INB-ADM-43.3
	expect(floor.every(({ top, bottom }) => top > panel.bottom - 64 && bottom < panel.bottom)).toBe(true);

	await button("본문에 넣기").click();
	// INB-ADM-43.4
	await expect.poll(() => insertBodyBlocks.mock.calls[0]?.[0].length).toBe(61);
	await button("긴 조각 더 보기").click();
	await menuItem("연결 해제").click();
	// INB-ADM-43.4
	await expect.poll(() => shown(page.getByText("연결한 자료가 없어요"))).toBe(true);
});

it("INB-ADM-44 글에 쓴 자료는 연결을 남긴 채 사용함으로 모이고 되돌릴 수 있다", async () => {
	const inbox = fakeInbox([
		stored({ id: "a", title: "인용할 글", entries: [to("entry-1"), to("entry-2")] }),
		stored({ id: "b", title: "넣을 메모", body: doc("넣을 문장"), entries: [to("entry-1")] }),
		stored({ id: "c", title: "다 쓴 글", entries: [{ ...to("entry-1"), used_at: new Date() }] }),
	]);
	const { insertBodyBlocks } = openReferences(inbox, editorContext("entry-1"));
	const places = () => ({ left: linked().sort(), used: listed("사용함").sort() });
	const total = () => page.getByRole("heading", { level: 2 }).element().textContent;
	// INB-ADM-44.1
	await expect.poll(places).toEqual({ left: ["넣을 메모", "인용할 글"], used: ["다 쓴 글"] });

	await rowButton("인용할 글", "사용함으로 표시");
	// INB-ADM-44.2
	await expect.poll(places).toEqual({ left: ["넣을 메모"], used: ["다 쓴 글", "인용할 글"] });
	// INB-ADM-44.2
	expect(inbox.update.mock.calls[0]?.[0]).toMatchObject({
		id: "a",
		entries: [to("entry-2"), { ...to("entry-1"), used: true }],
	});
	// INB-ADM-44.3
	expect(total()).toBe("자료 3");

	await rowButton("넣을 메모", "본문에 넣기");
	// INB-ADM-44.4
	await expect.poll(places).toEqual({ left: [], used: ["넣을 메모", "다 쓴 글", "인용할 글"] });
	// INB-ADM-44.4
	expect(insertBodyBlocks).toHaveBeenCalledOnce();

	await rowButton("다 쓴 글", "되돌리기");
	// INB-ADM-44.5
	await expect.poll(places).toEqual({ left: ["다 쓴 글"], used: ["넣을 메모", "인용할 글"] });

	await button("사용함 2").click();
	// INB-ADM-44.6
	await expect.poll(places).toEqual({ left: ["다 쓴 글"], used: [] });
	await button("사용함 2").click();
	// INB-ADM-44.6
	await expect.poll(() => listed("사용함").length).toBe(2);

	await row("인용할 글").click();
	const check = button("사용함으로 표시");
	const pressed = () => check.query()?.getAttribute("aria-pressed");
	// INB-ADM-44.7
	await expect.poll(pressed).toBe("true");
	await check.click();
	// INB-ADM-44.7
	await expect.poll(pressed).toBe("false");
});

it("INB-ADM-45 본문에 넣은 뒤 사용함으로 표시하지 못해도 넣은 글은 남고 실패를 알린다", async () => {
	const inbox = fakeInbox([stored({ title: "넣을 메모", entries: [to("entry-1")] })]);
	const held = heldFailure("INTERNAL_ERROR");
	inbox.update.mockImplementationOnce(held.answer);
	const { insertBodyBlocks } = openReferences(inbox, editorContext("entry-1"));
	await rowButton("넣을 메모", "본문에 넣기");
	await vi.waitFor(() => {
		if (inbox.update.mock.calls.length === 0) throw new Error("아직 표시를 보내지 않았다");
	});
	(button("넣을 메모 본문에 넣기").element() as HTMLButtonElement).click();
	held.fail();
	// INB-ADM-45.1
	await expect.poll(() => shown(page.getByText("본문에 넣었지만 사용함으로 표시하지 못했어요"))).toBe(true);
	// INB-ADM-45.2
	expect(insertBodyBlocks).toHaveBeenCalledOnce();
	// INB-ADM-45.3
	expect({ left: linked(), used: listed("사용함") }).toEqual({ left: ["넣을 메모"], used: [] });
});

it("INB-ADM-24 잇는 동안 다시 누를 수 없고 실패하면 알린다", async () => {
	const inbox = fakeInbox([stored({ id: "far", title: "먼 조각" })]);
	const held = heldFailure("CONFLICT");
	inbox.update.mockImplementationOnce(held.answer);
	openReferences(inbox, editorContext("entry-1"));
	await button("찾기").click();
	await button("먼 조각 연결").hover();
	const link = button("먼 조각 연결").element() as HTMLButtonElement;
	link.click();
	link.click();
	// INB-ADM-24.1
	await expect.poll(() => link?.matches(":disabled")).toBe(true);
	held.fail();
	// INB-ADM-24.2
	await expect.poll(() => shown(page.getByText("다른 곳에서 먼저 고쳤어요"))).toBe(true);
	// INB-ADM-24.1
	expect(inbox.update).toHaveBeenCalledOnce();
});

it("INB-ADM-28 편집기 슬래시 명령 /인박스로 조각을 고르면 본문에 블록을 삽입하고 현재 글에 쓴 자료로 연결한다", async () => {
	const slash = inboxAdmin.editorSlash?.[0];
	if (!slash?.when) throw new Error("슬래시 항목이 등록되어 있지 않다");
	// INB-ADM-28.1
	expect([
		slash.when(editorContext("entry-1")),
		slash.when(editorContext("new")),
		slash.when({ screen: "other" }),
	]).toEqual([true, false, false]);

	const linkedItem = stored({ id: "l1", title: "먼저 보이는 자료", entries: [to("entry-1")] });
	const freeItem = stored({ id: "f1", title: "검색할 조각", body: doc("슬래시로 넣을 문장") });
	const inbox = fakeInbox([linkedItem, freeItem]);
	const { insert, onClose } = openSlashPicker(inbox, editorContext("entry-1"));
	// INB-ADM-28.1
	await expect
		.poll(() =>
			page
				.getByRole("option")
				.elements()
				.map((el) => el.textContent),
		)
		.toEqual(["먼저 보이는 자료", "검색할 조각"]);

	await page.getByRole("option", { name: "검색할 조각" }).click();
	// INB-ADM-28.2
	await expect
		.poll(() => insert.mock.calls[0]?.[0])
		.toEqual([{ id: expect.any(String), type: "paragraph", content: [{ type: "text", text: "슬래시로 넣을 문장" }] }]);
	// INB-ADM-28.2
	await expect
		.poll(() => inbox.update.mock.calls[0]?.[0])
		.toMatchObject({ id: "f1", entries: [{ ...to("entry-1"), used: true }] });
	// INB-ADM-28.2
	await expect.poll(() => onClose.mock.calls.length).toBe(1);

	await page.getByRole("option", { name: "먼저 보이는 자료" }).click();
	// INB-ADM-28.3
	await expect
		.poll(() => inbox.update.mock.calls[1]?.[0])
		.toMatchObject({ id: "l1", entries: [{ ...to("entry-1"), used: true }] });
});
