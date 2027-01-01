import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { doc, stored } from "../../../dev/memory-store.ts";
import {
	button,
	card,
	confirmation,
	detail,
	failure,
	fakeInbox,
	notes,
	openInbox,
	shown,
	typedIn,
} from "./__test__/harness.tsx";

// 상세 창을 연 채 목록의 앞뒤 조각으로 넘기는 일과, 저장하는 중에 떠나는 일.

const title = () => detail().getByRole("textbox", { name: "제목" });
const named = (name: string) => page.getByRole("dialog", { name, exact: true });
const place = (text: string) => shown(detail().getByText(text, { exact: true }));

it("INB-ADM-36 상세 창을 연 채 단추와 방향키로 목록의 앞뒤 조각으로 넘긴다", async () => {
	openInbox(fakeInbox(notes("첫째", "둘째", "셋째")));
	await card("첫째").click();
	// INB-ADM-36.1
	await expect.poll(() => place("1 / 3")).toBe(true);
	// INB-ADM-36.1
	expect(button("이전 조각").element().getAttribute("aria-disabled")).toBe("true");
	const opened = detail().element();

	await userEvent.keyboard("{ArrowRight}");
	// INB-ADM-36.2
	await expect.poll(() => shown(named("둘째"))).toBe(true);
	await userEvent.keyboard("{ArrowRight}");
	// INB-ADM-36.2
	await expect.poll(() => shown(named("셋째"))).toBe(true);
	// INB-ADM-36.2
	expect(detail().element()).toBe(opened);
	// INB-ADM-36.1
	expect([place("3 / 3"), button("다음 조각").element().getAttribute("aria-disabled")]).toEqual([true, "true"]);

	await button("이전 조각").click();
	// INB-ADM-36.2
	await expect.poll(() => shown(named("둘째"))).toBe(true);

	await title().click();
	await userEvent.keyboard("{ArrowRight}{ArrowLeft}{ArrowLeft}");
	await detail().getByRole("textbox", { name: "본문" }).click();
	await userEvent.keyboard("{ArrowRight}{ArrowLeft}");
	// INB-ADM-36.3
	expect(shown(named("둘째"))).toBe(true);

	await title().fill("고친 둘째");
	await button("다음 조각").click();
	await confirmation().getByRole("button", { name: "취소" }).click();
	await vi.waitFor(() => {
		if (confirmation().query()) throw new Error("확인 창이 아직 열려 있다");
	});
	// INB-ADM-36.4
	expect(typedIn(title())).toBe("고친 둘째");
	await button("다음 조각").click();
	await confirmation().getByRole("button", { name: "나가기" }).click();
	// INB-ADM-36.4
	await expect.poll(() => typedIn(title())).toBe("셋째");
});

it("INB-ADM-37 저장하는 중에 떠나면 저장이 끝나기를 기다렸다가 남은 변경이 있을 때만 묻는다", async () => {
	const rows = notes("첫째", "둘째").map((row) => ({ ...row, entries: [{ collection: "posts", entry_id: "post-1" }] }));
	const inbox = fakeInbox(rows);
	const write = inbox.update.getMockImplementation();
	if (!write) throw new Error("저장하는 작업이 없다");
	/** 다음 저장을 붙들어 두고, 놓아주는 함수를 돌려준다. */
	const hold = () => {
		const gate = Promise.withResolvers<void>();
		inbox.update.mockImplementationOnce(async (input) => {
			await gate.promise;
			return write(input);
		});
		return gate;
	};
	const asked = vi.fn();
	const watching = new MutationObserver(() => confirmation().query() && asked());
	watching.observe(document.body, { childList: true, subtree: true });
	const saveHeld = async (text: string) => {
		const gate = hold();
		await title().fill(text);
		await button("저장").click();
		await button("저장 중").hover({ force: true });
		return gate;
	};
	const { navigate } = openInbox(inbox);
	await card("첫째").click();

	const moving = await saveHeld("고친 첫째");
	await button("다음 조각").click();
	// INB-ADM-37.1
	expect(shown(named("첫째"))).toBe(true);
	moving.resolve();
	// INB-ADM-37.1
	await expect.poll(() => shown(named("둘째"))).toBe(true);

	const closing = await saveHeld("고친 둘째");
	await userEvent.keyboard("{Escape}");
	closing.resolve();
	// INB-ADM-37.1
	await expect.poll(() => detail().query()).toBeNull();
	// INB-ADM-37.1
	expect([rows.map((row) => row.title), asked.mock.calls.length]).toEqual([["고친 첫째", "고친 둘째"], 0]);

	await card("고친 첫째").click();
	const failing = await saveHeld("실패할 제목");
	await button("닫기").click();
	failing.reject(failure("INTERNAL_ERROR"));
	// INB-ADM-37.2
	await expect.poll(() => shown(confirmation())).toBe(true);
	await confirmation().getByRole("button", { name: "취소" }).click();
	// INB-ADM-37.2
	await expect.poll(() => shown(detail().getByText("저장하지 못했어요"))).toBe(true);

	const typing = await saveHeld("보낸 제목");
	await button("닫기").click();
	await title().fill("그사이 고친 제목");
	typing.resolve();
	// INB-ADM-37.2
	await expect.poll(() => shown(confirmation())).toBe(true);
	await confirmation().getByRole("button", { name: "취소" }).click();

	const late = await saveHeld("늦게 끝난 저장");
	await button("닫기").click();
	// INB-ADM-37.3
	await expect.poll(() => shown(confirmation()), { timeout: 4000 }).toBe(true);
	late.resolve();
	// INB-ADM-37.4
	await expect.poll(() => [confirmation().query(), detail().query()]).toEqual([null, null]);
	watching.disconnect();

	await card("늦게 끝난 저장").click();
	const reading = await saveHeld("글로 떠나기 전 저장");
	await detail().getByRole("link", { name: "posts" }).click();
	// INB-ADM-37.5
	expect(navigate).not.toHaveBeenCalled();
	reading.resolve();
	// INB-ADM-37.5
	await expect.poll(() => navigate.mock.calls).toEqual([["/c/posts/post-1"]]);
});

it("INB-ADM-38 어떤 조각이든 제목 다음에 본문을 보이고 링크는 그 아래에 붙인다", async () => {
	const image = { id: "b1", type: "image", attrs: { mediaId: "m1" } };
	openInbox(
		fakeInbox([
			stored({ title: "링크", link_url: "https://typesafe.ai/jev", link_title: "JEV", body: doc("메모") }),
			stored({ title: "사진", body: { blocks: [image] } }),
			stored({ title: "생각", body: doc("적어 둔 말") }),
		]),
	);
	const body = () => detail().getByRole("textbox", { name: "본문" });
	/** 위에서부터 보이는 차례. */
	const order = async (name: string) => {
		await card(name).click();
		await body().hover();
		const parts = { 출처: detail().getByRole("link", { name: /^원문/ }), 제목: title(), 본문: body() };
		const tops = Object.entries(parts).flatMap(([part, target]) => {
			const element = target.query();
			return element ? [{ part, top: element.getBoundingClientRect().top }] : [];
		});
		await button("닫기").click();
		return tops.sort((a, b) => a.top - b.top).map(({ part }) => part);
	};
	// INB-ADM-38.1
	expect(await order("링크")).toEqual(["제목", "본문", "출처"]);
	// INB-ADM-38.2
	expect(await order("사진")).toEqual(["제목", "본문"]);
	// INB-ADM-38.3
	expect(await order("생각")).toEqual(["제목", "본문"]);
});
