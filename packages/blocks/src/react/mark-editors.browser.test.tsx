import type { Block } from "@monti-cms/core";
import { expect, test } from "vitest";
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

test("BLK-RCT-8 `<MontiAdmin />`의 `TooltipEditor`가 헤더 없는 2줄 입력으로 공백·빈 값과 IME `Enter`를 막고 `Shift+Enter` 줄바꿈·적용·커서 카드 수정·제거·1회 되돌리기를 처리한다", async () => {
	const { save } = await openPost([paragraph(text("설명할 글"))]);
	const area = page.getByRole("textbox", { name: "툴팁 설명" });
	const marked = () => document.querySelectorAll(".ProseMirror .monti-block-tooltip").length;
	selectText("설명할");
	// BLK-RCT-8.1
	await expect.poll(() => button("툴팁").query()).not.toBeNull();
	await button("툴팁").click();
	const dialog = page.getByRole("dialog", { name: "툴팁" });
	// BLK-RCT-8.1
	await expect.poll(() => document.activeElement === area.query()).toBe(true);
	// BLK-RCT-8.1
	expect([
		(area.element() as HTMLTextAreaElement).rows,
		dialog.element().querySelector("h1, h2, h3, [data-slot='popover-title']"),
	]).toEqual([2, null]);
	for (const blank of ["", "   "]) {
		await typeOver(area, `${blank}{Enter}`);
		// BLK-RCT-8.1
		await expect.poll(() => dialog.getByRole("alert").query()?.textContent).toBe("설명을 적어 주세요");
	}
	await typeOver(area, "첫 줄");
	composingEnter(area.element());
	// BLK-RCT-8.1
	expect([marked(), dialog.query() !== null]).toEqual([0, true]);

	await userEvent.keyboard("{Shift>}{Enter}{/Shift}둘째 줄{Enter}");
	// BLK-RCT-8.2
	await expect.poll(marked).toBe(1);
	// BLK-RCT-8.2
	expect(contentOf(await save())).toEqual([text("설명할", { type: "tooltip", text: "첫 줄\n둘째 줄" }), text(" 글")]);

	await pressText("설명할", 8);
	await button("수정").click();
	// BLK-RCT-8.2
	await expect.poll(() => document.activeElement === area.query()).toBe(true);
	const field = area.element() as HTMLTextAreaElement;
	const twoLines = field.getBoundingClientRect().height;
	// BLK-RCT-8.1
	expect(field.scrollHeight).toBe(field.clientHeight);
	const long = Array.from(
		{ length: 20 },
		(_, index) => `${index + 1}번째 줄에 적은, 칸의 폭보다 길어 다음 줄로 넘어가는 설명`,
	).join("\n");
	await area.fill(long);
	const submit = button("적용").element();
	const { left, top, width, height } = submit.getBoundingClientRect();
	// BLK-RCT-8.1
	expect({
		height: field.getBoundingClientRect().height,
		scrolls: field.scrollHeight > field.clientHeight,
		reachable: document.elementFromPoint(left + width / 2, top + height / 2) === submit,
	}).toEqual({ height: twoLines, scrolls: true, reachable: true });
	await button("적용").click();
	// BLK-RCT-8.2
	await expect.poll(bodyFocused).toBe(true);
	// BLK-RCT-8.2
	expect(contentOf(await save())).toEqual([text("설명할", { type: "tooltip", text: long }), text(" 글")]);

	await pressText("설명할", 20);
	await button("수정").click();
	// BLK-RCT-8.2
	await expect.poll(() => document.activeElement === area.query()).toBe(true);
	await typeOver(area, "고친 말{Enter}");
	// BLK-RCT-8.2
	await expect.poll(bodyFocused).toBe(true);
	// BLK-RCT-8.2
	expect(contentOf(await save())).toEqual([text("설명할", { type: "tooltip", text: "고친 말" }), text(" 글")]);
	await pressText("설명할", 30);
	await button("제거").click();
	// BLK-RCT-8.2
	await expect.poll(marked).toBe(0);
	await button("되돌리기").click();
	// BLK-RCT-8.2
	await expect.poll(marked).toBe(1);
});

test("BLK-RCT-9 `<MontiAdmin />`의 `ColorEditor`가 헤더 없는 2줄 스와치로 색을 적용하고 혼합 선택에서 한쪽 색을 비울 때 남은 조각의 색과 추가 속성을 보존하며 마지막 색 제거와 1회 되돌리기가 동작한다", async () => {
	const color = (attrs: object) => ({ type: "color", ...attrs });
	const [red, both] = [{ color: "red" }, { color: "red", background: "yellow", extra: "keep" }];
	const { save } = await openPost([paragraph(text("앞 조각", color(red)), text("뒤 조각", color(both)))]);
	const dialog = page.getByRole("dialog", { name: "글자 색" });
	const open = async (from: string, to = from) => {
		selectText(from, to);
		// BLK-RCT-9.1
		await expect.poll(() => button("글자 색").query()).not.toBeNull();
		await button("글자 색").click();
		// BLK-RCT-9.1
		await expect.poll(() => dialog.query()).not.toBeNull();
	};
	const close = async () => {
		await userEvent.keyboard("{Escape}");
		// BLK-RCT-9.1
		await expect.poll(bodyFocused).toBe(true);
	};
	const back = () => inBody(".monti-block-color[data-background]").dataset;

	await open("뒤 조각");
	const rows = dialog.getByRole("group").elements();
	// BLK-RCT-9.1
	expect([
		rows.map((row) => [row.ariaLabel, row.querySelectorAll("button").length]),
		(rows[0]?.getBoundingClientRect().bottom ?? 0) <= (rows[1]?.getBoundingClientRect().top ?? 0),
		dialog.element().querySelector("h1, h2, h3, [data-slot='popover-title']"),
	]).toEqual([
		[
			["글자", 9],
			["배경", 9],
		],
		true,
		null,
	]);
	await button("글자 파랑").click();
	// BLK-RCT-9.1
	await expect.poll(() => button("글자 파랑").element().ariaPressed).toBe("true");
	await close();
	const blue = [text("앞 조각", color(red)), text("뒤 조각", color({ ...both, color: "blue" }))];
	// BLK-RCT-9.1
	expect(contentOf(await save())).toEqual(blue);

	await open("앞 조각", "뒤 조각");
	await button("글자 기본").click();
	await close();
	const cleared = [text("앞 조각"), text("뒤 조각", color({ background: "yellow", extra: "keep" }))];
	// BLK-RCT-9.2
	expect(contentOf(await save())).toEqual(cleared);
	await button("되돌리기").click();
	// BLK-RCT-9.2
	await expect.poll(() => back().color).toBe("blue");
	// BLK-RCT-9.2
	expect(contentOf(await save())).toEqual(blue);

	await open("앞 조각", "뒤 조각");
	await button("글자 기본").click();
	await close();
	await open("뒤 조각");
	await button("배경 기본").click();
	await close();
	// BLK-RCT-9.2
	expect(contentOf(await save())).toEqual([text("앞 조각뒤 조각")]);
	await button("되돌리기").click();
	// BLK-RCT-9.2
	await expect.poll(() => ({ ...back() })).toEqual({ background: "yellow" });
	// BLK-RCT-9.2
	expect(contentOf(await save())).toEqual(cleared);
});
