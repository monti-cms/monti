import type { Block } from "@monti-cms/core";
import { expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { block, holding, paragraph, text } from "../__test__/docs";
import { body, button, composingEnter, inBody, openPost, openPublished, typeOver } from "./__test__/admin";

// 공개 `<MontiAdmin />`에 연결한 블록 에디터(`editorComponents`)와 발행본 보기.

const field = (name: string) => page.getByRole("textbox", { name, exact: true });
/** 블록들의 종류 · 속성 · 글만 남긴 모양. */
const shape = (blocks: readonly Block[] | undefined): unknown[] =>
	(blocks ?? []).map(({ type, attrs, content, children }) => [
		type,
		attrs ?? {},
		children ? shape(children) : (content ?? []).map((each) => ("text" in each ? each.text : "")).join(""),
	]);

/** 요소가 안의 것을 옆으로 넘치지 않게 담는지. */
const holdsWidth = (element: Element) => element.scrollWidth <= element.clientWidth;

const tab = (label: string, value: string) => holding("tab", { label }, paragraph(text(value)));
const column = (value: string) => holding("column", undefined, paragraph(text(value)));
/** 지금 보이는 탭 패널들의 글. */
const panels = () =>
	[...document.querySelectorAll('.ProseMirror [data-monti-custom="tab"]')]
		.filter((each) => each.checkVisibility())
		.map((each) => each.textContent);

test("BLK-EDT-1 편집기에서 콜아웃 제목과 톤을 그 자리에서 고칠 수 있고 IME 조합 중 `Enter`는 초점을 잃지 않는다", async () => {
	const { save } = await openPost([holding("callout", undefined, paragraph(text("알림")))]);
	const title = field("콜아웃 제목");
	// BLK-EDT-1.1
	await expect.poll(() => title.query()).not.toBeNull();
	await title.click();
	await userEvent.keyboard("새 제");
	composingEnter(title.element());
	// BLK-EDT-1.1
	expect(document.activeElement).toBe(title.element());
	await userEvent.keyboard("목");
	await userEvent.keyboard("{Enter}");
	await button("팁").click();
	// BLK-EDT-1.2
	await expect.poll(() => inBody(".monti-block-callout").dataset.tone).toBe("tip");
	const [callout] = await save();
	// BLK-EDT-1.2
	expect(callout?.attrs).toEqual({ title: "새 제목", tone: "tip" });
});

test("BLK-EDT-2 편집기에서 접기 블록을 여닫고 제목과 처음 펼침 설정을 바꿀 수 있다", async () => {
	const { save } = await openPost([
		paragraph(text("앞 문단")),
		holding("collapsible", { defaultOpen: false }, paragraph(text("숨은 글"))),
	]);
	const isShown = () => document.querySelector('[data-monti-custom="collapsible"] p')?.checkVisibility();
	// BLK-EDT-2.1
	await expect.poll(isShown).toBe(false);
	await button("펼치기").click();
	// BLK-EDT-2.1
	await expect.poll(isShown).toBe(true);
	await typeOver(field("접는 글 제목"), "더 보기");
	await button("처음 펼침").click();
	await button("접기").click();
	// BLK-EDT-2.1
	await expect.poll(isShown).toBe(false);
	const [, collapsible] = await save();
	// BLK-EDT-2.2
	expect(collapsible?.attrs).toEqual({ title: "더 보기", defaultOpen: true });
});

test("BLK-EDT-3 편집기에서 탭을 전환하면 선택이 보이는 패널로 옮겨지고 기본 탭 이름 동기화·추가·삭제가 저장된다", async () => {
	const { save } = await openPost([
		holding("tabs", { defaultValue: "첫 탭" }, tab("첫 탭", "첫 글"), tab("둘째 탭", "둘째 글")),
	]);
	/** 이름을 고치는 활성 탭이 가리키는 패널. */
	const controlled = () => {
		const panel = document.getElementById(field("탭 이름").element().getAttribute("aria-controls") ?? "");
		return [panel?.role, panel?.checkVisibility(), panel?.textContent];
	};
	await body().getByText("첫 글", { exact: true }).click();
	// BLK-EDT-3.1
	await expect.poll(panels).toEqual(["첫 글"]);
	// BLK-EDT-3.1
	expect(controlled()).toEqual(["tabpanel", true, "첫 글"]);
	await button("둘째 탭").click();
	// BLK-EDT-3.1
	await expect.poll(panels).toEqual(["둘째 글"]);
	// BLK-EDT-3.1
	expect(controlled()).toEqual(["tabpanel", true, "둘째 글"]);
	// BLK-EDT-3.1
	await expect.poll(() => document.activeElement).toBe(body().element());
	await userEvent.keyboard("쓴 ");
	// BLK-EDT-3.1
	await expect.poll(panels).toEqual(["쓴 둘째 글"]);

	await button("첫 탭").click();
	await typeOver(field("탭 이름"), "바뀐 탭{Enter}");
	// BLK-EDT-3.2
	expect(shape(await save())).toEqual([
		[
			"tabs",
			{ defaultValue: "바뀐 탭" },
			[
				["tab", { label: "바뀐 탭" }, [["paragraph", {}, "첫 글"]]],
				["tab", { label: "둘째 탭" }, [["paragraph", {}, "쓴 둘째 글"]]],
			],
		],
	]);
	await button("탭 추가").click();
	// BLK-EDT-3.3
	await expect.poll(() => (field("탭 이름").query() as HTMLInputElement | null)?.value).toBe("새 탭 3");
	await userEvent.keyboard("셋째 글");
	// BLK-EDT-3.3
	await expect.poll(panels).toEqual(["셋째 글"]);
	await button("둘째 탭").click();
	await button("탭 삭제").click();
	// BLK-EDT-3.3
	await expect.poll(panels).toEqual(["첫 글"]);
	const [tabs] = await save();
	// BLK-EDT-3.3
	expect(shape(tabs?.children)).toEqual([
		["tab", { label: "바뀐 탭" }, [["paragraph", {}, "첫 글"]]],
		["tab", { label: "새 탭 3" }, [["paragraph", {}, "셋째 글"]]],
	]);

	const long = "긴이름".repeat(50);
	await page.viewport(900, 800);
	await typeOver(field("탭 이름"), `${long}{Enter}`);
	const bar = inBody(".monti-block-tabs-bar");
	// BLK-EDT-3.2
	await expect.poll(() => bar.querySelector<HTMLElement>("[data-value]")?.dataset.value).toBe(long);
	const input = field("탭 이름").element();
	// BLK-EDT-3.2
	expect([
		holdsWidth(bar),
		holdsWidth(input),
		input.getBoundingClientRect().right <= bar.getBoundingClientRect().right,
	]).toEqual([true, false, true]);
	await page.viewport(1440, 900);
});

test("BLK-EDT-4 편집기에서 다단 블록의 열들이 나란히 서고 비율 변경과 열 추가가 저장된다", async () => {
	const { save } = await openPost([holding("columns", { widths: "60,40" }, column("왼쪽"), column("오른쪽"))]);
	// BLK-EDT-4.1
	await expect.poll(() => document.querySelectorAll('[data-monti-custom="column"]').length).toBe(2);
	const cells = () =>
		[...document.querySelectorAll('.ProseMirror [data-monti-custom="column"]')].map((each) =>
			each.getBoundingClientRect(),
		);
	const [left, right] = cells();
	// BLK-EDT-4.1
	expect([left?.top === right?.top, (left?.right ?? 0) < (right?.left ?? 0)]).toEqual([true, true]);
	// BLK-EDT-4.1
	expect((left?.width ?? 0) / (right?.width ?? 1)).toBeCloseTo(1.5, 1);
	await page.viewport(900, 800);
	await typeOver(field("1번 열 비율"), "99{Enter}");
	await typeOver(field("2번 열 비율"), "1{Enter}");
	const ratios = inBody(".monti-block-columns-ratios");
	// BLK-EDT-4.2
	await expect.poll(() => (cells()[1]?.width ?? 99) < 10).toBe(true);
	const edge = ratios.getBoundingClientRect().right;
	// BLK-EDT-4.2
	expect([
		holdsWidth(ratios),
		[...ratios.querySelectorAll("button")]
			.filter((each) => each.getBoundingClientRect().right > edge)
			.map((each) => each.ariaLabel),
	]).toEqual([true, []]);
	const grid = inBody(".monti-block-columns");
	// BLK-EDT-4.2
	expect([grid.scrollWidth - grid.clientWidth, body().element().scrollWidth - body().element().clientWidth]).toEqual([
		0, 0,
	]);
	await page.viewport(1440, 900);
	await typeOver(field("1번 열 비율"), "50{Enter}");
	await typeOver(field("2번 열 비율"), "50{Enter}");
	// BLK-EDT-4.2
	await expect.poll(() => cells().map(({ width }) => Math.round(width / (cells()[0]?.width ?? 1)))).toEqual([1, 1]);
	// BLK-EDT-4.2
	expect(
		[...grid.querySelectorAll(".monti-block-column, .monti-block-column > *")].filter(
			(each) => getComputedStyle(each).overflowX !== "visible",
		),
	).toEqual([]);
	const [columns] = await save();
	// BLK-EDT-4.2
	expect(columns?.attrs).toEqual({ widths: "50,50" });
	await button("열 추가").click();
	// BLK-EDT-4.2
	await expect.poll(() => new Set(cells().map(({ top }) => top)).size + cells().length).toBe(4);
	// BLK-EDT-4.2
	expect(shape(await save())).toEqual([
		[
			"columns",
			{},
			[
				["column", {}, [["paragraph", {}, "왼쪽"]]],
				["column", {}, [["paragraph", {}, "오른쪽"]]],
				["column", {}, [["paragraph", {}, ""]]],
			],
		],
	]);
});

test("BLK-EDT-5 발행본 보기에서는 블록과 마크의 모든 쓰기 컨트롤이 숨겨지고 문서가 바뀌지 않는다", async () => {
	const published = [
		holding("callout", { tone: "tip", title: "제목" }, paragraph(text("알림"))),
		holding("collapsible", { title: "접은 글", defaultOpen: true }, paragraph(text("안쪽"))),
		holding("tabs", { defaultValue: "둘째 탭" }, tab("첫 탭", "첫 글"), tab("둘째 탭", "둘째 글")),
		holding("columns", { widths: "60,40" }, column("왼쪽"), column("오른쪽")),
		paragraph(
			text("설명", { type: "tooltip", text: "도움말" }),
			text(" 사이 "),
			text("빨강", { type: "color", color: "red" }),
		),
		block("callout", undefined, { children: [] }),
	];
	const { saved } = await openPost([paragraph(text("초안"))], published);
	await openPublished();
	const shown = () => document.querySelector(".ProseMirror")?.textContent;
	// BLK-EDT-5.1
	await expect.poll(() => inBody(".monti-block-callout").dataset.tone).toBe("tip");
	// BLK-EDT-5.1
	expect([
		inBody(".monti-block-callout-title").textContent,
		inBody<HTMLDetailsElement>("details").open,
		inBody('[role="tab"][aria-selected="true"]').textContent,
		inBody(".monti-block-columns").style.getPropertyValue("--monti-columns"),
	]).toEqual(["제목", true, "둘째 탭", "minmax(0, 60fr) minmax(0, 40fr)"]);
	// BLK-EDT-5.1
	expect(document.querySelectorAll(".ProseMirror :is(input, textarea, button:not([role=tab]))").length).toBe(0);
	// BLK-EDT-5.1
	expect(panels()).toEqual(["둘째 글"]);
	const tabs = [...document.querySelectorAll<HTMLElement>('.ProseMirror [role="tab"]')];
	const controlled = tabs.map((each) => document.getElementById(each.getAttribute("aria-controls") ?? ""));
	// BLK-EDT-5.1
	expect(controlled.map((each) => [each?.role, each?.textContent, each?.getAttribute("aria-labelledby")])).toEqual([
		["tabpanel", "첫 글", tabs[0]?.id],
		["tabpanel", "둘째 글", tabs[1]?.id],
	]);
	await page.getByRole("tab", { name: "첫 탭" }).click();
	// BLK-EDT-5.1
	await expect.poll(panels).toEqual(["첫 글"]);

	const before = shown();
	await page.getByText("빨강", { exact: true }).click();
	await page.getByText("설명", { exact: true }).dblClick();
	await userEvent.keyboard("쓰기");
	await new Promise((resolve) => setTimeout(resolve, 200));
	// BLK-EDT-5.2
	expect([
		page
			.getByRole("toolbar")
			.elements()
			.map((each) => each.ariaLabel),
		button("툴팁").query(),
		button("글자 색").query(),
		field("툴팁 설명").query(),
		page.getByRole("dialog").query(),
	]).toEqual([[], null, null, null, null]);
	// BLK-EDT-5.2
	expect([shown(), saved]).toEqual([before, []]);
});
