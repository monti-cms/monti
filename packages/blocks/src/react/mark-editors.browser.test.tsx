import type { Block } from "@monti-cms/core";
import { expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { paragraph, text } from "../__test__/docs";
import { body, button, composingEnter, inBody, openPost, selectText, typeOver } from "./__test__/admin";

// 공개 `<MontiAdmin />`에 연결한 마크 에디터(`editorMarks`).

const contentOf = (blocks: readonly Block[]) => blocks[0]?.content;
const bodyFocused = () => document.activeElement === body().element();

/** 본문 글 `value`의 왼쪽에서 `x`px 떨어진 곳을 눌러 커서를 둔다. 같은 곳을 거듭 누르면 두 번 누르기가 된다. */
const pressText = (value: string, x: number) =>
	body()
		.getByText(value, { exact: true })
		.click({ position: { x, y: 8 } });

const area = page.getByRole("textbox", { name: "툴팁 설명" });
const markedTooltips = () => document.querySelectorAll(".ProseMirror .monti-block-tooltip").length;
const isAreaFocused = () => document.activeElement === area.query();

/** 본문에서 `from`부터 `to`까지 골라 도구 막대의 `name` 마크 편집기를 연다. */
async function openMark(name: string, from: string, to = from) {
	selectText(from, to);
	await vi.waitUntil(() => button(name).query());
	await button(name).click();
	await vi.waitUntil(() => page.getByRole("dialog", { name }).query());
}

test("BLK-MRK-1 툴팁 편집기에서 줄바꿈 설명을 적용하고 커서 카드로 수정·제거·1회 되돌리기를 할 수 있다", async () => {
	const { save } = await openPost([paragraph(text("설명할 글"))]);
	await openMark("툴팁", "설명할");
	// BLK-MRK-1.1
	await expect.poll(isAreaFocused).toBe(true);
	// BLK-MRK-1.1
	expect([
		(area.element() as HTMLTextAreaElement).rows,
		page.getByRole("dialog").element().querySelector("h1, h2, h3, [data-slot='popover-title']"),
	]).toEqual([2, null]);
	await userEvent.keyboard("첫 줄{Shift>}{Enter}{/Shift}둘째 줄{Enter}");
	// BLK-MRK-1.1
	await expect.poll(markedTooltips).toBe(1);
	// BLK-MRK-1.1
	expect(contentOf(await save())).toEqual([text("설명할", { type: "tooltip", text: "첫 줄\n둘째 줄" }), text(" 글")]);

	await pressText("설명할", 8);
	await button("수정").click();
	// BLK-MRK-1.2
	await expect.poll(isAreaFocused).toBe(true);
	const field = area.element() as HTMLTextAreaElement;
	const twoLines = field.getBoundingClientRect().height;
	// BLK-MRK-1.2
	expect(field.scrollHeight).toBe(field.clientHeight);
	const long = Array.from(
		{ length: 20 },
		(_, index) => `${index + 1}번째 줄에 적은, 칸의 폭보다 길어 다음 줄로 넘어가는 설명`,
	).join("\n");
	await area.fill(long);
	const submit = button("적용").element();
	const { left, top, width, height } = submit.getBoundingClientRect();
	// BLK-MRK-1.2
	expect({
		height: field.getBoundingClientRect().height,
		scrolls: field.scrollHeight > field.clientHeight,
		reachable: document.elementFromPoint(left + width / 2, top + height / 2) === submit,
	}).toEqual({ height: twoLines, scrolls: true, reachable: true });
	await button("적용").click();
	// BLK-MRK-1.2
	await expect.poll(bodyFocused).toBe(true);
	// BLK-MRK-1.2
	expect(contentOf(await save())).toEqual([text("설명할", { type: "tooltip", text: long }), text(" 글")]);

	await pressText("설명할", 20);
	await button("수정").click();
	// BLK-MRK-1.2
	await expect.poll(isAreaFocused).toBe(true);
	await typeOver(area, "고친 말{Enter}");
	// BLK-MRK-1.2
	await expect.poll(bodyFocused).toBe(true);
	// BLK-MRK-1.2
	expect(contentOf(await save())).toEqual([text("설명할", { type: "tooltip", text: "고친 말" }), text(" 글")]);
	await pressText("설명할", 30);
	await button("제거").click();
	// BLK-MRK-1.2
	await expect.poll(markedTooltips).toBe(0);
	await button("되돌리기").click();
	// BLK-MRK-1.2
	await expect.poll(markedTooltips).toBe(1);
});

const color = (attrs: object) => ({ type: "color", ...attrs });
const colorDialog = page.getByRole("dialog", { name: "글자 색" });
const openColor = (from: string, to = from) => openMark("글자 색", from, to);
async function closeColor() {
	await userEvent.keyboard("{Escape}");
	await vi.waitUntil(bodyFocused);
}

test("BLK-MRK-2 글자 색 편집기에서 색을 바꿀 때 기존 추가 속성이 보존된다", async () => {
	const attrs = { color: "red", background: "yellow", extra: "keep" };
	const { save } = await openPost([paragraph(text("칠한 조각", color(attrs)))]);
	await openColor("칠한 조각");
	const rows = colorDialog.getByRole("group").elements();
	// BLK-MRK-2.1
	expect([
		rows.map((row) => [row.ariaLabel, row.querySelectorAll("button").length]),
		(rows[0]?.getBoundingClientRect().bottom ?? 0) <= (rows[1]?.getBoundingClientRect().top ?? 0),
		colorDialog.element().querySelector("h1, h2, h3, [data-slot='popover-title']"),
	]).toEqual([
		[
			["글자", 9],
			["배경", 9],
		],
		true,
		null,
	]);
	await button("글자 파랑").click();
	// BLK-MRK-2.2
	await expect.poll(() => button("글자 파랑").element().ariaPressed).toBe("true");
	await closeColor();
	// BLK-MRK-2.2
	expect(contentOf(await save())).toEqual([text("칠한 조각", color({ ...attrs, color: "blue" }))]);
});

test("BLK-MRK-3 혼합 선택에서 한쪽 색을 비우면 남은 색 조각은 보존되고 마지막 색을 비우면 마크가 제거되며 각 단계를 한 번에 되돌릴 수 있다", async () => {
	const [red, both] = [{ color: "red" }, { color: "red", background: "yellow", extra: "keep" }];
	const first = [text("앞 조각", color(red)), text("뒤 조각", color(both))];
	const { save } = await openPost([paragraph(...first)]);
	const back = () => ({ ...inBody(".monti-block-color[data-background]").dataset });

	await openColor("앞 조각", "뒤 조각");
	await button("글자 기본").click();
	await closeColor();
	const cleared = [text("앞 조각"), text("뒤 조각", color({ background: "yellow", extra: "keep" }))];
	// BLK-MRK-3.1
	expect(contentOf(await save())).toEqual(cleared);
	await button("되돌리기").click();
	// BLK-MRK-3.2
	await expect.poll(back).toEqual({ color: "red", background: "yellow" });
	// BLK-MRK-3.2
	expect(contentOf(await save())).toEqual(first);

	await openColor("앞 조각", "뒤 조각");
	await button("글자 기본").click();
	await closeColor();
	await openColor("뒤 조각");
	await button("배경 기본").click();
	await closeColor();
	// BLK-MRK-3.2
	expect(contentOf(await save())).toEqual([text("앞 조각뒤 조각")]);
	await button("되돌리기").click();
	// BLK-MRK-3.2
	await expect.poll(back).toEqual({ background: "yellow" });
	// BLK-MRK-3.2
	expect(contentOf(await save())).toEqual(cleared);
});

test("BLK-MRK-4 툴팁 편집기는 빈 값·공백 전용 입력을 오류로 거절하고 IME 조합 중 `Enter`는 제출하지 않는다", async () => {
	await openPost([paragraph(text("설명할 글"))]);
	const dialog = page.getByRole("dialog", { name: "툴팁" });
	for (const blank of ["", "   "]) {
		await openMark("툴팁", "설명할");
		await typeOver(area, `${blank}{Enter}`);
		// BLK-MRK-4.1
		await expect.poll(() => dialog.getByRole("alert").query()?.textContent).toBe("설명을 적어 주세요");
		// BLK-MRK-4.1
		expect(markedTooltips()).toBe(0);
		await userEvent.keyboard("{Escape}");
		await vi.waitUntil(() => !dialog.query());
	}
	await openMark("툴팁", "설명할");
	await typeOver(area, "첫 줄");
	composingEnter(area.element());
	// BLK-MRK-4.2
	expect([markedTooltips(), dialog.query() !== null]).toEqual([0, true]);
});
