import type { Block } from "@monti-cms/core";
import { expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { codeAs, effect, holding, paragraph, text } from "../__test__/docs";
import { button, CODE_SITE, caretBefore, openPost, pasteText, selectText } from "./__test__/admin";
import { allIn, checkbox, numberAt, numbersOf, redo, toolNames, undo } from "./__test__/code-editor";

// 공개 `<MontiAdmin />`에 연결한 코드 블록 편집기: 줄 고르기 · 줄 효과 · 접기 · 글을 따라 움직이는 줄.

const LETTERS = "alpha\nbravo\ncharlie\ndelta\necho\nfoxtrot";
const FIVE = "alpha\nbravo\ncharlie\ndelta\necho";
const focusedName = () => document.activeElement?.ariaLabel;
const isInBody = () => document.activeElement?.classList.contains("ProseMirror");
const selected = () => window.getSelection()?.toString();
const shownBars = () => [...document.querySelectorAll('[role="toolbar"][aria-label="코드 블록"]')];
const linesOf = (block: Block | undefined) => block?.attrs?.lines;
/** 줄 효과 판의 이름. */
const menuTitle = () => document.querySelector('[role="dialog"]')?.ariaLabel ?? null;
const rowOf = (name: string) => checkbox(name).element().closest('[data-slot="popover-row"]') as HTMLElement;
const checked = (name: string) => [checkbox(name).element().ariaChecked, rowOf(name).innerText.replace(/\s+/g, " ")];
const close = () => userEvent.keyboard("{Escape}");
const fold = (name: string) => page.getByRole("button", { name, exact: true });

test("BLK-CLN-1 줄 번호 선택과 우클릭·키보드 도구 행으로 줄 효과 메뉴를 열어 6종 줄 효과를 부분 선택 포함해 토글하고 저장한다", async () => {
	const { save } = await openPost(
		[
			codeAs("code", { lineNumbers: true, lines: [effect("plus", 1, 2)] }, text(FIVE)),
			holding("codeExplorer", undefined, codeAs("nested", { title: "src/run.ts" }, text(FIVE))),
		],
		undefined,
		CODE_SITE,
	);
	const ways = [
		() => numberAt("code", 2).dropTo(numberAt("code", 3)),
		async () => {
			await numberAt("code", 2).click();
			await numberAt("code", 3).click({ modifiers: ["Shift"] });
		},
	];
	for (const pick of ways) {
		await pick();
		// BLK-CLN-1.1
		await expect.poll(menuTitle).toBe("2–3번째 줄 효과");
		// BLK-CLN-1.1
		expect(checked("추가 (+)")).toEqual(["mixed", "추가 (+) 1/2"]);
		await numberAt("code", 3).click({ button: "right" });
		// BLK-CLN-1.1
		expect(menuTitle()).toBe("2–3번째 줄 효과");
		await close();
	}
	await numberAt("code", 2).dropTo(numberAt("code", 3));
	await checkbox("강조").click();
	await checkbox("경고").click();
	const [first] = await save();
	const painted = [effect("highlight", 1, 3), effect("plus", 1, 2), effect("warning", 1, 3)];
	// BLK-CLN-1.1
	expect(linesOf(first)).toHaveLength(3);
	// BLK-CLN-1.1
	expect(linesOf(first)).toEqual(expect.arrayContaining(painted));

	for (const id of ["code", "nested"]) {
		// 편집기는 제가 고른 자리를 옮긴 직후의 변경을 잠시 듣지 않는다.
		await vi.waitUntil(() => {
			caretBefore(id, "lta");
			return toolNames(id).length > 0;
		});
		await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
		await vi.waitUntil(() => shownBars().length === 1);
		await userEvent.keyboard("{Tab}");
		// BLK-CLN-1.2
		expect([focusedName(), selected()]).toEqual(["언어", "lta\nec"]);
		await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
		// BLK-CLN-1.2
		expect([isInBody(), selected()]).toEqual([true, "lta\nec"]);
		await userEvent.keyboard("{Tab}");
		for (let left = 6; left > 0 && focusedName() !== "줄 효과"; left -= 1) await userEvent.keyboard("{Tab}");
		await userEvent.keyboard("{Enter}");
		// BLK-CLN-1.2
		await expect.poll(menuTitle).toBe("4–5번째 줄 효과");
		await checkbox("오류").click();
		// BLK-CLN-1.2
		await expect
			.poll(() => numbersOf(id).slice(3))
			.toEqual([
				[4, "error"],
				[5, "error"],
			]);
		await close();
		// BLK-CLN-1.2
		await expect.poll(() => [menuTitle(), focusedName()]).toEqual([null, "줄 효과"]);
		await close();
		// BLK-CLN-1.2
		await expect.poll(() => [isInBody(), selected()]).toEqual([true, "lta\nec"]);
	}
	const [second, explorer] = await save();
	// BLK-CLN-1.2
	expect(linesOf(second)).toEqual(expect.arrayContaining([...painted, effect("error", 3, 5)]));
	// BLK-CLN-1.2
	expect(linesOf(explorer?.children?.[0])).toEqual([effect("error", 3, 5)]);
});

const edges = (id: string) => allIn(id, "[data-edge]").map(({ dataset }) => dataset.edge);
const shownLines = (id: string) => numbersOf(id).map(([line]) => line);

test("BLK-CLN-2 줄 효과 메뉴로 여러 줄을 접고 처음부터 펼치기·접기 해제를 제어하며 닫힌 접기 안에 커서가 들어가면 임시로 펼쳐진다", async () => {
	const { save, saved } = await openPost([codeAs("code", { lineNumbers: true }, text(LETTERS))], undefined, CODE_SITE);
	await numberAt("code", 2).dropTo(numberAt("code", 4));
	await fold("이 줄들 접기").click();
	await close();
	// BLK-CLN-2.1
	await expect.poll(() => [edges("code"), fold("2번째 줄부터 접기").elements().length]).toEqual([["mid", "end"], 1]);
	await fold("2번째 줄부터 접기").click();
	// BLK-CLN-2.1
	await expect.poll(() => [shownLines("code"), button("접힌 2줄").elements().length]).toEqual([[1, 2, 5, 6], 1]);
	const [folded] = await save();
	selectText("charlie");
	// BLK-CLN-2.1
	await expect.poll(() => shownLines("code")).toEqual([1, 2, 3, 4, 5, 6]);
	// BLK-CLN-2.1
	expect([linesOf(folded), saved.length, (button("저장").element() as HTMLButtonElement).disabled]).toEqual([
		[effect("collapse", 1, 4)],
		1,
		true,
	]);

	await numberAt("code", 2).dropTo(numberAt("code", 4));
	await page.getByRole("switch", { name: "처음부터 펼치기" }).click();
	const [open] = await save();
	// BLK-CLN-2.2
	expect(linesOf(open)).toEqual([effect("collapse", 1, 4, { open: true })]);
	await numberAt("code", 2).dropTo(numberAt("code", 4));
	await fold("접기 해제").click();
	const [bare] = await save();
	// BLK-CLN-2.2
	expect(linesOf(bare)).toEqual([]);
});

test("BLK-CLN-3 기존 접기와 교차하거나 시작 줄이 같은 범위는 줄 효과 메뉴에서 접기가 비활성화된다", async () => {
	const lines = [effect("collapse", 1, 4, { open: true })];
	await openPost([codeAs("code", { lineNumbers: true, lines }, text(LETTERS))], undefined, CODE_SITE);
	for (const [from, to] of [
		[3, 5],
		[2, 5],
	] as const) {
		await numberAt("code", from).dropTo(numberAt("code", to));
		await vi.waitUntil(() => menuTitle() === `${from}–${to}번째 줄 효과`);
		// BLK-CLN-3.1
		expect([
			(fold("이 줄들 접기").element() as HTMLButtonElement).disabled,
			page.getByText("다른 접기와 겹침").elements().length,
		]).toEqual([true, 1]);
		await close();
	}
});

const rule = (line: number) => ({ scope: "line", line, name: "underline", pattern: "echo", flags: "" });
/** `by`줄 밀린 접기 · 강조 · 한 줄 규칙. */
const movedBy = (by: number) => ({
	language: "ts",
	title: "src/a.ts",
	lines: [effect("collapse", 1 + by, 4 + by), effect("highlight", 4 + by, 5 + by)],
	rules: [rule(4 + by)],
});

test("BLK-CLN-4 중첩 코드 블록에서 여러 줄을 붙여넣거나 삭제하면 줄 효과와 한 줄 규칙이 따라 움직이고 1회 되돌리기·다시 실행으로 함께 복구된다", async () => {
	const { save } = await openPost(
		[paragraph(text("글")), holding("codeExplorer", undefined, codeAs("code", movedBy(0), text(LETTERS)))],
		undefined,
		CODE_SITE,
	);
	const nested = async () => {
		const [, explorer] = await save();
		return [explorer?.children?.[0]?.attrs, explorer?.children?.[0]?.content];
	};
	const original = [movedBy(0), [text(LETTERS)]];
	const moved = [movedBy(2), [text(`x\ny\n${LETTERS}`)]];
	/** 편집기가 화면에서 고른 자리를 문서의 자리로 읽을 때까지 기다린다. */
	const settle = () => new Promise((resolve) => setTimeout(resolve, 100));
	/** `word`의 바로 앞에 커서를 둔다. */
	const caretBefore = async (word: string) => {
		selectText(word);
		await settle();
		await userEvent.keyboard("{ArrowLeft}");
		await settle();
	};
	await caretBefore("alpha");
	pasteText("x\ny\n");
	// BLK-CLN-4.1
	expect(await nested()).toEqual(moved);
	await undo();
	// BLK-CLN-4.1
	expect(await nested()).toEqual(original);
	await redo();
	// BLK-CLN-4.1
	expect(await nested()).toEqual(moved);

	await caretBefore("x");
	await userEvent.keyboard("{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Backspace}");
	// BLK-CLN-4.2
	expect(await nested()).toEqual(original);
	await undo();
	// BLK-CLN-4.2
	expect(await nested()).toEqual(moved);
	await redo();
	// BLK-CLN-4.2
	expect(await nested()).toEqual(original);
});
