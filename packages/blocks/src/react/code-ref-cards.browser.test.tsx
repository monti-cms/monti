import type { Block } from "@monti-cms/core";
import { expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { codeAs, effect, holding, paragraph, text } from "../__test__/docs";
import { button, caretBefore, openPost, SITE } from "./__test__/admin";
import { allIn, numberAt, undo } from "./__test__/code-editor";
import {
	barGone,
	draftBody,
	litLines,
	openRefCard,
	pressCard,
	readCard,
	refState,
	refsOf,
	shownLines,
	sourceBody,
} from "./__test__/code-links";

// 공개 `<MontiAdmin />`의 코드 연결 카드, 끊긴 연결의 표시, 읽기 전용 본문의 코드 연결.

const FIVE = "alpha\nbravo\ncharlie\ndelta\necho";
const ref = (block: string, anchor = "c1") => ({ type: "codeRef", block, anchor });
const anchor = (id: string, start: number, end = start + 1) => effect("anchor", start, end, { id });
const code = (id: string, lines: unknown[], attrs: Record<string, unknown> = {}) =>
	codeAs(id, { lineNumbers: true, ...(lines.length > 0 ? { lines } : {}), ...attrs }, text(FIVE));
const linesOf = (block: Block | undefined) => block?.attrs?.lines;
const spacer = () => Array.from({ length: 30 }, () => paragraph(text("빈 줄")));
const isSaved = () => (button("저장").element() as HTMLButtonElement).disabled;
const relinkTo = async (word: string, id: string, line: number) => {
	await pressCard(word, "다시 연결");
	await numberAt(id, line).click();
	await barGone();
};

test("BLK-CRD-1 유효한 코드 연결 카드의 코드로 이동이 닫힌 접기·비활성 탭·비활성 파일·닫힌 줄 접기를 모두 펼쳐 대상 줄을 강조한다", async () => {
	const util = code("util", [effect("collapse", 0, 4), anchor("c1", 2)], { title: "src/util.ts" });
	const explorer = holding("codeExplorer", { open: "src/main.ts" }, code("main", [], { title: "src/main.ts" }), util);
	const tabs = holding(
		"tabs",
		undefined,
		holding("tab", { label: "글" }, paragraph(text("첫 탭"))),
		holding("tab", { label: "코드" }, explorer),
	);
	await openPost([
		paragraph(text("먼저", ref("util")), text(" 그리고 "), text("다음", ref("raw", "r1"))),
		...spacer(),
		holding("collapsible", { title: "더 보기" }, tabs),
		...spacer(),
		codeAs("raw", {}, text('// @line anchor {0-0} id="r1"\nconst raw = 1;')),
	]);
	// BLK-CRD-1.1
	expect(readCard(await openRefCard("먼저"))).toEqual([
		"src/util.ts · 3번째 줄",
		["코드로 이동", "다시 연결", "연결 해제"],
	]);
	await pressCard("먼저", "코드로 이동");
	// BLK-CRD-1.2
	await expect.poll(() => [litLines(document, "util"), isSaved()]).toEqual([[3], true]);
	await pressCard("다음", "코드로 이동");
	// BLK-CRD-1.2
	await expect.poll(() => [litLines(document, "raw"), isSaved()]).toEqual([[2], true]);
});

test("BLK-CRD-2 연결 해제 시 공유 중인 앵커는 보존하고 마지막 참조를 해제할 때만 미참조 앵커를 함께 정리하며 1회 되돌리기로 복구한다", async () => {
	const lines = [effect("highlight", 0, 1), anchor("c1", 1)];
	const { save } = await openPost([
		paragraph(
			text("첫", ref("code")),
			text("째", ref("code"), { type: "bold" }),
			text(" 말 "),
			text("둘째", ref("code")),
		),
		code("code", lines),
	]);
	await pressCard("첫", "연결 해제");
	const shared = await save();
	// BLK-CRD-2.1
	expect([refsOf(shared[0]), linesOf(shared[1])]).toEqual([[["둘째", "code", "c1"]], lines]);
	await pressCard("둘째", "연결 해제");
	const [prose, bare] = await save();
	// BLK-CRD-2.2
	expect([refsOf(prose), linesOf(bare)]).toEqual([[], [effect("highlight", 0, 1)]]);
	await undo();
	// BLK-CRD-2.2
	expect(await save()).toEqual(shared);
});

test("BLK-CRD-3 다시 연결로 같은 코드 블록의 다른 줄이나 다른 코드 블록의 줄로 교체하면 이전 미참조 앵커까지 한 번에 정리된다", async () => {
	const { save } = await openPost([
		paragraph(text("연결", ref("a")), text(" 글")),
		code("a", [anchor("c1", 0)]),
		code("b", []),
	]);
	await relinkTo("연결", "a", 3);
	const inside = await save();
	// BLK-CRD-3.1
	expect([refsOf(inside[0]), linesOf(inside[1])]).toEqual([[["연결", "a", "c2"]], [anchor("c2", 2)]]);
	await relinkTo("연결", "b", 2);
	const [prose, a, b] = await save();
	// BLK-CRD-3.2
	expect([refsOf(prose), linesOf(a), linesOf(b)]).toEqual([[["연결", "b", "c1"]], [], [anchor("c1", 1)]]);
	await undo();
	// BLK-CRD-3.2
	expect(await save()).toEqual(inside);
});

test("BLK-CRD-4 대상 줄 삭제로 끊긴 연결은 초안에서 빨간 점선과 끊김 카드로 표시되고 다시 연결로 복구된다", async () => {
	await openPost([
		paragraph(text("이은", ref("code")), text(" 그리고 "), text("끊긴", ref("none"))),
		code("code", [anchor("c1", 1)]),
	]);
	const broken = document.querySelector('.ProseMirror [data-code-ref="broken"]') as HTMLElement;
	const { textDecorationStyle, textDecorationColor, color } = getComputedStyle(broken);
	// BLK-CRD-4.1
	expect([refState("이은"), broken.textContent, textDecorationStyle, textDecorationColor === color]).toEqual([
		"valid",
		"끊긴",
		"dotted",
		false,
	]);
	// BLK-CRD-4.1
	expect(readCard(await openRefCard("끊긴"))).toEqual(["끊긴 코드 연결", ["다시 연결", "연결 해제"]]);
	await relinkTo("끊긴", "code", 4);
	// BLK-CRD-4.1
	await expect.poll(() => refState("끊긴")).toBe("valid");

	await vi.waitUntil(() => {
		caretBefore("code", "bravo");
		return document.querySelector('[role="toolbar"][aria-label="코드 블록"]');
	});
	await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}{Backspace}");
	// BLK-CRD-4.2
	await expect.poll(() => [refState("이은"), refState("끊긴")]).toEqual(["broken", "valid"]);
	await undo();
	// BLK-CRD-4.2
	await expect.poll(() => [refState("이은"), refState("끊긴")]).toEqual(["valid", "valid"]);
});

/** `root`에서 코드 연결이 강조한 줄들. */
const focused = (root: ParentNode) =>
	[...root.querySelectorAll<HTMLElement>("[data-focused]")]
		.filter((each) => each.checkVisibility())
		.map((each) => each.textContent.trim());

test("BLK-CRD-5 발행본 보기와 번역 분할 화면에서 닫힌 접기 줄 연결과 중복 블록 ID 격리가 정확히 동작한다", async () => {
	const post = (word: string) => [
		paragraph(
			text(`${word} 연결`, ref("code")),
			text(" · "),
			text(`${word} 걸침`, ref("code", "c2")),
			text(" 그리고 "),
			text(`${word} 끊김`, ref("none")),
		),
		code("code", [effect("collapse", 0, 4), anchor("c1", 2), anchor("c2", 0, 3)]),
	];
	await openPost(post("초안"), post("발행"), SITE, { source: post("원문") });
	await button("발행 및 글 작업").click();
	await page.getByRole("menuitem", { name: "발행본 보기" }).click();
	await button("발행 걸침").click();
	const published = (button("발행 연결").element() as HTMLElement).closest(".ProseMirror") as HTMLElement;
	// BLK-CRD-5.1
	await expect.poll(() => focused(published)).toEqual(["alpha", "bravo", "charlie"]);
	await new Promise((resolve) => setTimeout(resolve, 1200));
	await button("발행 연결").click();
	// BLK-CRD-5.1
	await expect.poll(() => focused(published)).toEqual(["charlie"]);
	await new Promise((resolve) => setTimeout(resolve, 1600));
	// BLK-CRD-5.1
	expect(focused(published)).toEqual(["charlie"]);
	// BLK-CRD-5.1
	expect([published.textContent?.includes("발행 끊김"), button("발행 끊김").elements()]).toEqual([true, []]);
	// BLK-CRD-5.2
	expect(focused(document)).toEqual(["charlie"]);

	await page.getByRole("button", { name: "초안으로 돌아가기" }).first().click();
	await vi.waitUntil(draftBody);
	await button("원문 연결").click();
	// BLK-CRD-5.2
	await expect.poll(() => [focused(sourceBody()), litLines(draftBody(), "code")]).toEqual([["charlie"], []]);
	await vi.waitUntil(() => focused(sourceBody()).length === 0, { timeout: 4000 });
	await pressCard("초안 연결", "코드로 이동");
	// BLK-CRD-5.2
	await expect.poll(() => [focused(sourceBody()), litLines(draftBody(), "code")]).toEqual([[], [3]]);
});

test("BLK-CRD-6 파일명과 앵커 ID의 HTML 특수문자가 평문으로만 표시되고 번역 `blockLinks` 연결이 유효하게 이동한다", async () => {
	const NAME = "<img src=x onerror=alert(1)>";
	const EVIL = "<svg onload=alert(1)>";
	await openPost(
		[
			paragraph(text("꺾쇠", ref("tr", EVIL)), text(" 그리고 "), text("원문 줄", ref("ko-code"))),
			...spacer(),
			code("tr", [anchor(EVIL, 0), anchor("c1", 2)], { title: NAME }),
		],
		undefined,
		SITE,
		{ source: [code("ko-code", [effect("collapse", 0, 4), anchor("c1", 2)])], links: { "ko-code": "tr" } },
	);
	// BLK-CRD-6.2
	await expect.poll(() => [refState("꺾쇠"), refState("원문 줄")]).toEqual(["valid", "valid"]);
	const [summary] = readCard(await openRefCard("꺾쇠"));
	// BLK-CRD-6.1
	expect([summary, document.querySelectorAll("img[src=x], svg[onload]").length]).toEqual([`${NAME} · 1번째 줄`, 0]);
	await pressCard("원문 줄", "코드로 이동");
	// BLK-CRD-6.2
	await expect.poll(() => litLines(draftBody(), "tr")).toEqual([3]);
	// BLK-CRD-6.2
	expect([litLines(sourceBody(), "ko-code"), shownLines(sourceBody(), "ko-code")]).toEqual([[], [1, 5]]);
	// BLK-CRD-6.1
	expect(allIn("tr", "img, svg[onload]")).toEqual([]);
});
