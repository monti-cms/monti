import type { Block } from "@monti-cms/core";
import { expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { codeAs, effect, paragraph, text } from "../__test__/docs";
import { body, button, composingEnter, openPost, SITE } from "./__test__/admin";
import { numberAt, oneIn, undo } from "./__test__/code-editor";
import {
	barGone,
	barText,
	caretIn,
	dragWord,
	linkTo,
	pressInBar,
	refsOf,
	settle,
	startFromLine,
	startLink,
} from "./__test__/code-links";

// 공개 `<MontiAdmin />`에서 본문 글자와 코드 줄을 잇는다.

const FIVE = "alpha\nbravo\ncharlie\ndelta\necho";
const FOUR = "alpha\nbravo\ncharlie\ndelta";
const WORDS = () => paragraph(text("하나 둘 셋"));
const code = (attrs: Record<string, unknown>, ...content: NonNullable<Block["content"]>) =>
	codeAs("code", { lineNumbers: true, ...attrs }, ...content);
const ref = (block: string, anchor: string) => ({ type: "codeRef", block, anchor });
const anchor = (id: string, start: number, end: number) => effect("anchor", start, end, { id });
const linesOf = (block: Block | undefined) => block?.attrs?.lines;
const isInBody = () => document.activeElement === body().element();

test("BLK-LNK-1 본문에서 글자를 골라 코드 줄을 드래그하면 자동 `c1`/`c2` 앵커가 연결되고 1회 되돌리기로 함께 취소된다", async () => {
	const { save } = await openPost([WORDS(), code({}, text(FIVE))]);
	await linkTo("하나", "code", 2, 3);
	await linkTo("둘", "code", 5);
	const [prose, linked] = await save();
	// BLK-LNK-1.1
	expect([refsOf(prose), linesOf(linked)]).toEqual([
		[
			["하나", "code", "c1"],
			["둘", "code", "c2"],
		],
		[anchor("c1", 1, 3), anchor("c2", 4, 5)],
	]);
	await undo();
	const [undone, kept] = await save();
	// BLK-LNK-1.2
	expect([refsOf(undone), linesOf(kept)]).toEqual([[["하나", "code", "c1"]], [anchor("c1", 1, 3)]]);
});

test("BLK-LNK-2 이미 앵커가 있는 같은 코드 줄 범위에 연결하면 기존 앵커 ID를 중복 없이 재사용한다", async () => {
	const lines = [anchor("c1", 1, 3)];
	const { save } = await openPost([WORDS(), code({ lines }, text(FIVE))]);
	await linkTo("하나", "code", 2, 3);
	const [prose, linked] = await save();
	// BLK-LNK-2.1
	expect([refsOf(prose), linesOf(linked)]).toEqual([[["하나", "code", "c1"]], lines]);
});

test("BLK-LNK-3 새 코드 줄에 연결할 때 끊긴 `codeRef`가 여전히 참조하는 예약 ID를 재사용하지 않는다", async () => {
	const { save } = await openPost([
		paragraph(text("하나 "), text("끊긴", ref("code", "c2"))),
		code({ lines: [anchor("c1", 0, 1)] }, text(FIVE)),
	]);
	await linkTo("하나", "code", 5);
	const [prose, linked] = await save();
	// BLK-LNK-3.1
	expect([refsOf(prose), linesOf(linked)]).toEqual([
		[
			["하나", "code", "c3"],
			["끊긴", "code", "c2"],
		],
		[anchor("c1", 0, 1), anchor("c3", 4, 5)],
	]);
});

test("BLK-LNK-4 코드 줄 효과 메뉴의 본문 글자와 연결에서 마우스 드래그로 본문 글자에 연결하고 코드 안이나 빈 클릭은 무시한다", async () => {
	const { save } = await openPost([WORDS(), code({}, text(FOUR))]);
	await startFromLine("code", 1);
	await oneIn("code", "pre").click();
	await settle();
	// BLK-LNK-4.1
	expect(barText()).toContain("연결할 본문 글자를 선택하세요");
	await page.elementLocator(document.querySelector(".ProseMirror p") as HTMLElement).click();
	await settle();
	// BLK-LNK-4.1
	expect(barText()).toContain("연결할 본문 글자를 선택하세요");
	await dragWord("하나");
	await barGone();
	const [prose, linked] = await save();
	// BLK-LNK-4.1
	expect([refsOf(prose), linesOf(linked)]).toEqual([[["하나", "code", "c1"]], [anchor("c1", 0, 1)]]);
	await undo();
	const [undone, bare] = await save();
	// BLK-LNK-4.2
	expect([refsOf(undone), linesOf(bare)]).toEqual([[], undefined]);
});

test("BLK-LNK-5 코드에서 본문 연결 시 키보드 선택과 `ModeBar` 연결 버튼 또는 `Enter`로 확정한다", async () => {
	const { save } = await openPost([WORDS(), code({}, text(FOUR))]);
	const ways = [() => pressInBar(/^연결/), () => userEvent.keyboard("{Enter}")];
	for (const confirm of ways) {
		await startFromLine("code", 3);
		await caretIn("하나");
		await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
		await settle();
		// BLK-LNK-5.1
		expect(barText()).toMatch(/^연결할 본문 글자를 선택하세요.*연결/);
		await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
		composingEnter(body().element());
		await settle();
		// BLK-LNK-5.1
		expect([barText() !== null, window.getSelection()?.toString()]).toEqual([true, "하나"]);
		await confirm();
		await barGone();
		const [prose, linked] = await save();
		// BLK-LNK-5.1
		expect([refsOf(prose), linesOf(linked)]).toEqual([[["하나", "code", "c1"]], [anchor("c1", 2, 3)]]);
		await undo();
		await save();
	}
});

test("BLK-LNK-6 키보드 `CodeNumber` `Enter`로 코드 줄에 연결하고 `Escape`와 취소 버튼은 문서를 바꾸지 않고 초점을 돌려준다", async () => {
	const { save, saved } = await openPost([WORDS(), code({}, text(FOUR))]);
	for (const cancel of [() => userEvent.keyboard("{Escape}"), () => pressInBar(/^취소/)]) {
		await startLink("하나");
		await cancel();
		await barGone();
		// BLK-LNK-6.1
		await expect
			.poll(() => [isInBody(), (button("저장").element() as HTMLButtonElement).disabled, saved.length])
			.toEqual([true, true, 0]);
	}
	await startLink("하나");
	const isOnLine = () => document.activeElement?.ariaLabel === "2번째 줄";
	for (let left = 12; left > 0 && !isOnLine(); left -= 1) await userEvent.keyboard("{Tab}");
	// BLK-LNK-6.2
	expect(isOnLine()).toBe(true);
	await userEvent.keyboard("{Enter}");
	await barGone();
	// BLK-LNK-6.2
	expect(isInBody()).toBe(true);
	const [prose, linked] = await save();
	// BLK-LNK-6.2
	expect([refsOf(prose), linesOf(linked)]).toEqual([[["하나", "code", "c1"]], [anchor("c1", 1, 2)]]);
});

test("BLK-LNK-7 원시 펜스 코드 블록에 첫 시각적 코드 링크를 걸면 정제 줄로 구조화되고 1회 되돌리기로 원시 펜스까지 복구된다", async () => {
	const raw = codeAs("raw", { meta: "lnum" }, text("// [!code ++]\nconst x = 1;\nconst y = 2;"));
	const { save } = await openPost([WORDS(), raw]);
	await linkTo("하나", "raw", 3);
	const [prose, linked] = await save();
	// BLK-LNK-7.1
	expect([refsOf(prose), linked?.content, linesOf(linked)]).toEqual([
		[["하나", "raw", "c1"]],
		[text("const x = 1;\nconst y = 2;")],
		[effect("plus", 0, 1), anchor("c1", 1, 2)],
	]);
	await undo();
	const [undone, back] = await save();
	// BLK-LNK-7.2
	expect([refsOf(undone), back]).toEqual([[], raw]);
});

test("BLK-LNK-8 번역 클릭 연결·발행본 보기 전환·진행 중 문서 변경이 발생하면 코드 링크 모드가 즉시 취소된다", async () => {
	const draft = [WORDS(), code({}, text(FOUR))];
	const source = [{ ...paragraph(text("원문")), id: "ko-1" }];
	const { save } = await openPost(draft, [paragraph(text("발행한 글"))], SITE, { source });

	await startLink("하나");
	await button("발행 및 글 작업").click();
	await page.getByRole("menuitem", { name: "발행본 보기" }).click();
	await barGone();
	await page.getByRole("button", { name: "초안으로 돌아가기" }).first().click();
	await vi.waitUntil(() => body().query());
	// BLK-LNK-8.1
	expect(barText()).toBeNull();

	await startLink("하나");
	await page.getByText("원문", { exact: true }).last().hover();
	await button("연결").click();
	// BLK-LNK-8.1
	await expect.poll(barText).toContain("연결할 번역 블록을 클릭하세요");
	await userEvent.keyboard("{Escape}");
	await barGone();

	await startLink("둘");
	await userEvent.keyboard("쓴 글");
	await barGone();
	await numberAt("code", 1).click();
	await userEvent.keyboard("{Escape}");
	const [prose, linked] = await save();
	// BLK-LNK-8.1
	expect([refsOf(prose), linesOf(linked), prose?.content]).toEqual([[], undefined, [text("하나 쓴 글 셋")]]);
});
