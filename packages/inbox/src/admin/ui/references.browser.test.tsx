import type { AdminPluginApi, AdminPluginContext } from "@monti-cms/admin";
import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { doc, stored } from "../../../dev/memory-store.ts";
import inboxAdmin from "../index.ts";
import {
	button,
	editorContext,
	emptyNotice,
	failure,
	fakeInbox,
	heldFailure,
	listAnswered,
	offCenter,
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
/** 저장하지 않은 새 글 하나를 연 편집 화면. 부를 때마다 다른 새 글이다. */
const newEntry = () => editorContext("new", { editorSessionId: crypto.randomUUID() });
const menuItem = (name: string) => page.getByRole("menuitem", { name, exact: true });

it("INB-ADM-22 저장된 글과 새 글에서 연결한 조각 수를 보이고 글을 옮기면 그 글의 자료로 바뀐다", async () => {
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
	]).toEqual([true, true, false]);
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

	move(editorContext("entry-9"));
	// INB-ADM-22.3
	await expect.poll(() => shown(button("자료 연결하기"))).toBe(true);
	// INB-ADM-22.3
	expect(offCenter(emptyNotice("연결한 자료가 없어요"))).toEqual([0, 0]);
	await button("자료 연결하기").click();
	// INB-ADM-22.4
	await expect.poll(() => listed("찾기").length).toBe(3);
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

it("INB-ADM-46 저장하지 않은 새 글에 연결한 자료는 첫 저장 때 이어지고 저장하지 않고 떠나면 다른 글에 남지 않는다", async () => {
	const { onEntryCreated, statusBar } = inboxAdmin;
	const useBadge = statusBar?.[0]?.useBadge;
	if (!onEntryCreated || !useBadge) throw new Error("새 글을 받는 곳이 등록되어 있지 않다");
	const inbox = fakeInbox([
		stored({ id: "a", title: "쓴 조각", entries: [to("entry-2")] }),
		stored({ id: "b", title: "남은 조각", created_at: new Date(Date.UTC(2026, 11, 31)) }),
	]);
	const context = newEntry();
	const { api, move, openStatusBar, close } = openReferences(inbox, context);
	await button("자료 연결하기").click();
	await button("쓴 조각 연결").click();
	await button("남은 조각 연결").click();
	await button("자료 목록으로").click();
	await rowButton("쓴 조각", "사용함으로 표시");
	const places = () => ({ left: linked(), used: listed("사용함") });
	const both = { left: ["남은 조각"], used: ["쓴 조각"] };
	// INB-ADM-46.1
	await expect.poll(places).toEqual(both);
	// INB-ADM-46.1
	await expect.poll(readHook(inbox, (own) => useBadge(own, context)).value).toBe(2);

	const another = newEntry();
	move(another);
	// INB-ADM-46.2
	await expect.poll(() => shown(button("자료 연결하기"))).toBe(true);
	onEntryCreated(api, { collection: "posts", entryId: "other", editorSessionId: another.editorSessionId ?? "" });
	move(context);
	// INB-ADM-46.1
	await expect.poll(places).toEqual(both);
	// INB-ADM-46.2
	expect(inbox.update).not.toHaveBeenCalled();

	inbox.update.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
	onEntryCreated(api, { collection: "posts", entryId: "made", editorSessionId: context.editorSessionId ?? "" });
	move({ ...context, entryId: "made" });
	const notice = page.getByText("이 글에 연결하지 못했어요");
	// INB-ADM-46.4
	await expect.poll(() => shown(notice)).toBe(true);
	const sent = () => inbox.update.mock.calls.map(([input]) => input);
	const first = { id: "b", entries: [{ ...to("made"), used: false }] };
	// INB-ADM-46.3
	expect(sent()).toMatchObject([first, { id: "a", entries: [to("entry-2"), { ...to("made"), used: true }] }]);
	// INB-ADM-46.4
	expect(places()).toEqual(both);
	// INB-ADM-46.6
	expect(openStatusBar.mock.calls).toEqual([["inbox:references"]]);

	await button("다시 시도").click();
	// INB-ADM-46.5
	await expect.poll(() => shown(notice)).toBe(false);
	// INB-ADM-46.5
	expect(sent().slice(2)).toMatchObject([first]);
	// INB-ADM-46.5
	expect(places()).toEqual(both);
	close();

	// 첫 서버 목록까지 읽지 못해도 아직 서버에 잇지 못한 로컬 자료는 남는다.
	const pendingInbox = fakeInbox([stored({ title: "연결 대기 자료" })]);
	const pendingContext = newEntry();
	const pendingOpen = openReferences(pendingInbox, pendingContext);
	await button("자료 연결하기").click();
	await button("연결 대기 자료 연결").click();
	await button("자료 목록으로").click();
	await row("연결 대기 자료").findElement();
	const pendingRead = pendingInbox.list.getMockImplementation();
	if (!pendingRead) throw new Error("자료 목록 작업이 없다");
	const savedId = "pending-made";
	pendingInbox.list.mockImplementation(async (input) => {
		if (input?.entry_id === savedId) throw failure("INTERNAL_ERROR");
		return pendingRead(input);
	});
	pendingInbox.update.mockRejectedValue(failure("INTERNAL_ERROR"));
	onEntryCreated(pendingOpen.api, {
		collection: "posts",
		entryId: savedId,
		editorSessionId: pendingContext.editorSessionId ?? "",
	});
	pendingOpen.move({ ...pendingContext, entryId: savedId });
	await page.getByText("이 글에 연결하지 못했어요").findElement();
	await vi.waitUntil(() =>
		pendingInbox.list.mock.calls.some(
			([input], index) =>
				input?.entry_id === savedId && pendingInbox.list.mock.settledResults[index]?.type === "rejected",
		),
	);
	// INB-ADM-46.4
	expect([shown(row("연결 대기 자료")), shown(page.getByText("이 글에 연결하지 못했어요"))]).toEqual([true, true]);
});

it("INB-ADM-48 키보드로 자료 줄을 사용함으로 표시하거나 연결을 풀어도 초점이 목록에 남는다", async () => {
	const at = (day: number) => new Date(Date.UTC(2027, 0, day));
	const inbox = fakeInbox(
		["셋째", "둘째", "첫째"].map((title, index) =>
			stored({ title, created_at: at(index + 1), entries: [to("entry-1")] }),
		),
	);
	openReferences(inbox, editorContext("entry-1"));
	await vi.waitFor(() => {
		if (linked().length !== 3) throw new Error("아직 목록을 읽지 않았다");
	});
	const focused = () => document.activeElement?.textContent;
	(button("첫째 사용함으로 표시").element() as HTMLElement).focus();
	await userEvent.keyboard("{Enter}");
	// INB-ADM-48.1
	await expect.poll(focused).toBe("둘째");

	(button("셋째 더 보기").element() as HTMLElement).focus();
	await userEvent.keyboard("{Enter}");
	await menuItem("연결 해제").hover();
	await userEvent.keyboard("{End}{Enter}");
	await vi.waitFor(() => {
		if (linked().length !== 1) throw new Error("아직 연결을 풀지 않았다");
	});
	// INB-ADM-48.2
	await expect.poll(focused).toBe("둘째");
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
	]).toEqual([true, true, false]);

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

	const fresh = fakeInbox([stored({ title: "새 글에 넣을 조각" })]);
	const context = newEntry();
	const unsaved = openSlashPicker(fresh, context);
	await page.getByRole("option", { name: "새 글에 넣을 조각" }).click();
	// INB-ADM-28.4
	await expect.poll(() => unsaved.onClose.mock.calls.length).toBe(1);
	// INB-ADM-28.4
	expect([unsaved.insert.mock.calls.length, fresh.update.mock.calls.length]).toEqual([1, 0]);
	openReferences(fresh, context);
	// INB-ADM-28.4
	await expect.poll(() => listed("사용함")).toEqual(["새 글에 넣을 조각"]);
});

it("INB-ADM-49 본문에 넣기를 기다리는 사이 다른 글을 열면 그 글에 들어가지 않는다", async () => {
	const inbox = fakeInbox([stored({ id: "a", title: "늦은 조각" })]);
	const context = newEntry();
	let open = context.editorSessionId;
	const { api, move, insertBodyBlocks } = openReferences(inbox, context);
	insertBodyBlocks.mockImplementation((_blocks, { editorSessionId } = {}) => editorSessionId === open);
	await button("자료 연결하기").click();
	await button("늦은 조각 연결").click();
	await button("자료 목록으로").click();
	const read = inbox.get.getMockImplementation();
	if (!read) throw new Error("읽는 작업이 없다");
	/** `본문에 넣기`를 누르고, 그때 읽은 조각의 답을 붙들어 둔다. 놓아줄 때는 그사이 첫 저장이 고친 것을 모르는 낡은 답이다. */
	const startInsert = async () => {
		const gate = Promise.withResolvers<void>();
		const before = inbox.get.mock.calls.length;
		inbox.get.mockImplementationOnce(async (input) => {
			const answer = await read(input);
			await gate.promise;
			return answer;
		});
		await rowButton("늦은 조각", "본문에 넣기");
		await vi.waitFor(() => {
			if (inbox.get.mock.calls.length === before) throw new Error("아직 조각을 읽지 않았다");
		});
		return gate.resolve;
	};
	const sent = () => inbox.update.mock.calls.map(([input]) => input);

	const answerFirst = await startInsert();
	inboxAdmin.onEntryCreated?.(api, {
		collection: "posts",
		entryId: "made",
		editorSessionId: context.editorSessionId ?? "",
	});
	const saved = { ...context, entryId: "made" };
	move(saved);
	await vi.waitFor(() => {
		if (sent().length === 0) throw new Error("아직 새 글에 잇지 않았다");
	});
	answerFirst();
	// INB-ADM-49.1
	await expect.poll(() => listed("사용함")).toEqual(["늦은 조각"]);
	// INB-ADM-49.1
	expect([insertBodyBlocks.mock.results[0]?.value, sent().at(-1)]).toMatchObject([
		true,
		{ id: "a", entries: [{ ...to("made"), used: true }] },
	]);

	await rowButton("늦은 조각", "되돌리기");
	await vi.waitFor(() => {
		if (!linked().includes("늦은 조각")) throw new Error("아직 되돌리지 않았다");
	});
	const count = sent().length;
	const answerSecond = await startInsert();
	const other = editorContext("other", { editorSessionId: crypto.randomUUID() });
	open = other.editorSessionId;
	move(other);
	answerSecond();
	// INB-ADM-49.2
	await expect
		.poll(() => insertBodyBlocks.mock.calls.slice(1).map(([, options]) => options))
		.toEqual([{ editorSessionId: context.editorSessionId }]);
	// INB-ADM-49.2
	expect(insertBodyBlocks.mock.results[1]?.value).toBe(false);
	move(saved);
	await vi.waitFor(() => {
		if (linked().length === 0) throw new Error("아직 목록을 읽지 않았다");
	});
	// INB-ADM-49.3
	expect([sent().length - count, linked()]).toEqual([0, ["늦은 조각"]]);
});

/** 새 글의 첫 저장이 끝났다고 알리고, 생긴 글의 id를 돌려준다. 담아 둔 자료는 시험끼리 함께 쓰므로 글마다 id가 다르다. */
function firstSave(api: AdminPluginApi, { editorSessionId = "" }: AdminPluginContext): string {
	const entryId = crypto.randomUUID();
	inboxAdmin.onEntryCreated?.(api, { collection: "posts", entryId, editorSessionId });
	return entryId;
}

/** 새 글에 이은 조각 하나를 본문에 넣는 사이 첫 저장이 연결을 적는다. 저장 전에 읽은 값은 `answer`를 불러야 온다. */
async function saveDuringInsert() {
	const inbox = fakeInbox([stored({ id: "a", title: "늦은 조각" })]);
	const context = newEntry();
	const { api, move, insertBodyBlocks, close } = openReferences(inbox, context);
	await button("자료 연결하기").click();
	await button("늦은 조각 연결").click();
	await button("자료 목록으로").click();
	const read = inbox.get.getMockImplementation();
	if (!read) throw new Error("읽는 작업이 없다");
	const gate = Promise.withResolvers<void>();
	inbox.get.mockImplementationOnce(async (input) => {
		const before = await read(input);
		await gate.promise;
		return before;
	});
	await rowButton("늦은 조각", "본문에 넣기");
	await vi.waitFor(() => {
		if (inbox.get.mock.calls.length === 0) throw new Error("아직 조각을 읽지 않았다");
	});
	const entryId = firstSave(api, context);
	move({ ...context, entryId });
	await vi.waitFor(() => {
		if (inbox.update.mock.settledResults.length === 0) throw new Error("아직 새 글에 잇지 않았다");
	});
	const { updated_at } = await read({ id: "a" });
	inbox.update.mockClear();
	return { entryId, inbox, insertBodyBlocks, close, savedAt: updated_at, answer: gate.resolve };
}

it("INB-ADM-53 본문에 넣기를 기다리는 사이 새 글의 첫 저장이 끝나도 본문에는 한 번만 들어가고 사용함으로 표시된다", async () => {
	const notice = page.getByText("본문에 넣었지만 사용함으로 표시하지 못했어요");
	const saved = await saveDuringInsert();
	saved.answer();
	// INB-ADM-53.2
	await expect.poll(() => listed("사용함")).toEqual(["늦은 조각"]);
	// INB-ADM-53.1
	expect(saved.insertBodyBlocks).toHaveBeenCalledOnce();
	// INB-ADM-53.2
	expect([saved.inbox.update.mock.lastCall?.[0], shown(notice)]).toEqual([
		{ id: "a", entries: [{ ...to(saved.entryId), used: true }], expected_updated_at: saved.savedAt },
		false,
	]);
	saved.close();

	const blocked = await saveDuringInsert();
	blocked.inbox.update.mockRejectedValue(failure("CONFLICT"));
	blocked.answer();
	// INB-ADM-53.3
	await expect.poll(() => shown(notice)).toBe(true);
	// INB-ADM-53.3
	expect([blocked.inbox.update.mock.calls.length, blocked.insertBodyBlocks.mock.calls.length]).toEqual([2, 1]);
});

it("INB-ADM-54 접어 둔 자료 패널은 첫 저장 때 자료를 연결하지 못하면 저절로 펼쳐진다", async () => {
	const inbox = fakeInbox([stored({ id: "a", title: "담은 조각" })]);
	const context = newEntry();
	const { api, move } = openReferences(inbox, context);
	await button("자료 연결하기").click();
	await button("담은 조각 연결").click();
	await button("패널 접기").click();
	inbox.update.mockRejectedValueOnce(failure("INTERNAL_ERROR"));
	const entryId = firstSave(api, context);
	move({ ...context, entryId });
	const notice = page.getByText("이 글에 연결하지 못했어요");
	// INB-ADM-54.1
	await expect.poll(() => [shown(notice), shown(button("다시 시도"))]).toEqual([true, true]);

	await button("패널 접기").click();
	await new Promise((resolve) => setTimeout(resolve, 100));
	// INB-ADM-54.2
	expect([shown(notice), shown(button("패널 펼치기"))]).toEqual([false, true]);
});

it("INB-ADM-50 글에 연결한 자료가 200건을 넘어도 모두 꺼내 보고, 이미 연결한 조각은 찾기에 다시 나오지 않는다", async () => {
	const at = (index: number) => new Date(Date.UTC(2027, 0, 1) - index * 1000);
	const rows = Array.from({ length: 201 }, (_, index) =>
		stored({
			id: `linked-${index}`,
			title: index === 200 ? "가장 오래된 자료" : `자료 ${index}`,
			created_at: at(index),
			entries: [to("entry-1")],
		}),
	);
	const inbox = fakeInbox([...rows, stored({ id: "free", title: "가장 새로운 메모", created_at: at(-1) })]);
	const context = editorContext("entry-1");
	openReferences(inbox, context);
	const title = () => page.getByRole("heading", { level: 2 }).element().textContent;
	// INB-ADM-50.1
	await expect.poll(title).toBe("자료 201");
	await button("찾기").click();
	await page.getByRole("searchbox").fill("가장");
	// INB-ADM-50.1
	await expect.poll(() => listed("찾기")).toEqual(["가장 새로운 메모"]);

	const slash = openSlashPicker(inbox, context);
	await page.getByRole("combobox").fill("가장");
	const group = (name: string) =>
		page
			.getByRole("group", { name })
			.getByRole("option")
			.elements()
			.map((element) => element.textContent);
	// INB-ADM-50.2
	await expect
		.poll(() => [group("연결된 자료"), group("인박스")])
		.toEqual([["가장 오래된 자료"], ["가장 새로운 메모"]]);
	slash.close();

	await button("자료 목록으로").click();
	await row("자료 199").element().scrollIntoView();
	// INB-ADM-50.3
	await expect.poll(() => linked().length).toBe(201);
	// INB-ADM-50.3
	expect(inbox.list.mock.calls.map(([input]) => input)).toContainEqual({ ...to("entry-1"), limit: 200, offset: 200 });

	await rowButton("가장 오래된 자료", "더 보기");
	await menuItem("연결 해제").click();
	// INB-ADM-50.4
	await expect.poll(title).toBe("자료 200");
});

it("INB-ADM-58 참고 자료를 다시 읽지 못해도 이전 결과를 유지한다", async () => {
	const failureTitle = "최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.";
	const results = [];
	const recoveries = [];
	for (const finding of [false, true]) {
		for (const populated of [false, true]) {
			const entry = to("entry-1");
			const rows = populated ? [stored({ title: "이전 자료", entries: finding ? [] : [entry] })] : [];
			const inbox = fakeInbox(rows);
			const opened = openReferences(inbox, editorContext("entry-1"));
			if (finding) {
				await button("자료 연결하기").click();
			}
			const emptyTitle = finding ? "찾는 조각이 없어요" : "연결한 자료가 없어요";
			const prior = populated ? row("이전 자료") : page.getByText(emptyTitle, { exact: true });
			await prior.findElement();
			const read = inbox.list.getMockImplementation();
			if (!read) throw new Error("자료 목록 작업이 없다");
			const target = (input: Parameters<typeof inbox.list>[0]) =>
				finding ? input?.entry_id === undefined : input?.entry_id === entry.entry_id;
			inbox.list.mockImplementation(async (input) => {
				if (target(input)) throw failure("INTERNAL_ERROR");
				return read(input);
			});
			await opened.invalidate("inbox");
			await page.getByText(failureTitle).findElement();
			const retry = button("다시 시도");
			await retry.findElement();
			results.push([shown(prior), shown(retry), finding || populated || shown(button("자료 연결하기"))]);
			const before = inbox.list.mock.calls.length;
			const tagsBefore = inbox.tags.mock.calls.length;
			const writesBefore = inbox.update.mock.calls.length;
			rows.push(stored({ title: "갱신 자료", entries: finding ? [] : [entry] }));
			inbox.list.mockImplementation(read);
			await retry.click();
			await row("갱신 자료").findElement();
			await vi.waitUntil(() => page.getByText(failureTitle).query() === null);
			recoveries.push([
				inbox.list.mock.calls.slice(before).length,
				inbox.list.mock.calls.slice(before).every(([input]) => target(input)),
				inbox.tags.mock.calls.length - tagsBefore,
				inbox.update.mock.calls.length - writesBefore,
				shown(row("갱신 자료")),
				page.getByText(failureTitle).query() === null,
			]);
			opened.close();
		}
	}
	// INB-ADM-58.1
	expect(results).toEqual(Array.from({ length: 4 }, () => [true, true, true]));
	// INB-ADM-58.2
	expect(recoveries).toEqual(Array.from({ length: 4 }, () => [1, true, 0, 0, true, true]));
});

it("INB-ADM-60 /인박스에서 자료 조회에 실패하면 실패한 목록만 다시 읽을 수 있다", async () => {
	const firstError = "인박스를 불러오지 못했어요";
	const staleError = "최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.";
	const noResult = page.getByText("찾는 조각이 없어요", { exact: true });
	const option = (name: string) => page.getByRole("option", { name, exact: true });
	type Scope = "linked" | "search";
	const cases: { cached: boolean; empty?: boolean; failed: Scope[]; visible: boolean[] }[] = [
		{ cached: false, failed: ["linked", "search"], visible: [false, false, false] },
		{ cached: false, failed: ["linked"], visible: [true, true, false] },
		{ cached: false, failed: ["search"], visible: [true, false, false] },
		{ cached: true, failed: ["linked"], visible: [true, true, false] },
		{ cached: true, failed: ["search"], visible: [true, true, false] },
		{ cached: true, empty: true, failed: ["linked", "search"], visible: [false, false, true] },
	];
	const results = [];
	const reads = [];
	const recoveries = [];
	const scopeOf = (input: Parameters<ReturnType<typeof fakeInbox>["list"]>[0]): Scope =>
		input?.entry_id === undefined ? "search" : "linked";
	for (const scenario of cases) {
		const context = editorContext("entry-1");
		const rows = scenario.empty
			? []
			: [stored({ title: "연결 자료", entries: [to("entry-1")] }), stored({ title: "검색 자료" })];
		const inbox = fakeInbox(rows);
		const read = inbox.list.getMockImplementation();
		if (!read) throw new Error("자료 목록 작업이 없다");
		let fail = !scenario.cached;
		inbox.list.mockImplementation(async (input) => {
			if (fail && scenario.failed.includes(scopeOf(input))) throw failure("INTERNAL_ERROR");
			return read(input);
		});
		const opened = openSlashPicker(inbox, context);
		if (scenario.cached) {
			if (scenario.empty) await noResult.findElement();
			else {
				await option("연결 자료").findElement();
				await option("검색 자료").findElement();
			}
			fail = true;
			await opened.invalidate("inbox");
		}
		const message = page.getByText(scenario.cached ? staleError : firstError, { exact: true });
		await message.findElement();
		const retry = button("목록 다시 시도");
		await retry.findElement();
		await vi.waitUntil(() =>
			scenario.failed.every((scope) =>
				inbox.list.mock.calls.some(
					([input], index) => scopeOf(input) === scope && inbox.list.mock.settledResults[index]?.type === "rejected",
				),
			),
		);
		if (scenario.visible[0]) await option("연결 자료").findElement();
		if (scenario.visible[1]) await option("검색 자료").findElement();
		results.push([
			shown(option("연결 자료")),
			shown(option("검색 자료")),
			shown(noResult),
			shown(message),
			shown(retry),
		]);
		const before = inbox.list.mock.calls.length;
		const added = scenario.failed.map((scope) => {
			const title = scope === "linked" ? "갱신 연결 자료" : "갱신 검색 자료";
			rows.push(stored({ title, entries: scope === "linked" ? [to("entry-1")] : [] }));
			return option(title);
		});
		fail = false;
		await retry.click();
		await Promise.all(added.map((item) => item.findElement()));
		await vi.waitUntil(
			() => page.getByText(firstError).query() === null && page.getByText(staleError).query() === null,
		);
		reads.push({
			scopes: inbox.list.mock.calls
				.slice(before)
				.map(([input]) => scopeOf(input))
				.sort(),
			inserts: opened.insert.mock.calls.length,
			writes: inbox.update.mock.calls.length,
			detailReads: inbox.get.mock.calls.length,
		});
		recoveries.push([added.every(shown), retry.query() === null]);
		opened.close();
	}
	// INB-ADM-60.1
	expect(results).toEqual(cases.map(({ visible }) => [...visible, true, true]));
	// INB-ADM-60.2
	expect(reads).toEqual(
		cases.map(({ failed }) => ({ scopes: [...failed].sort(), inserts: 0, writes: 0, detailReads: 0 })),
	);
	// INB-ADM-60.3
	expect(recoveries).toEqual(cases.map(() => [true, true]));
});
