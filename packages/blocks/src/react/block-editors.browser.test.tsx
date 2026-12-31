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

test("BLK-RCT-5 `<MontiAdmin />`에 `editorComponents`를 연결하면 `callout`과 `collapsible`을 인플레이스로 편집하고 IME 조합 입력을 안전하게 처리한다", async () => {
	const { save } = await openPost([
		holding("callout", undefined, paragraph(text("알림"))),
		holding("collapsible", { defaultOpen: false }, paragraph(text("숨은 글"))),
	]);
	const title = field("콜아웃 제목");
	// BLK-RCT-5.1
	await expect.poll(() => title.query()).not.toBeNull();
	await title.click();
	await userEvent.keyboard("새 제");
	composingEnter(title.element());
	// BLK-RCT-5.1
	expect(document.activeElement).toBe(title.element());
	await userEvent.keyboard("목");
	await userEvent.keyboard("{Enter}");
	await button("팁").click();
	// BLK-RCT-5.1
	await expect.poll(() => inBody(".monti-block-callout").dataset.tone).toBe("tip");

	const hidden = () => inBody('[data-monti-custom="collapsible"] p').checkVisibility();
	// BLK-RCT-5.2
	expect(hidden()).toBe(false);
	await button("펼치기").click();
	// BLK-RCT-5.2
	await expect.poll(hidden).toBe(true);
	await typeOver(field("접는 글 제목"), "더 보기");
	await button("처음 펼침").click();
	await button("접기").click();
	// BLK-RCT-5.2
	await expect.poll(hidden).toBe(false);

	const [callout, collapsible] = await save();
	// BLK-RCT-5.1
	expect(callout?.attrs).toEqual({ title: "새 제목", tone: "tip" });
	// BLK-RCT-5.2
	expect(collapsible?.attrs).toEqual({ title: "더 보기", defaultOpen: true });
});

const tab = (label: string, value: string) => holding("tab", { label }, paragraph(text(value)));
const column = (value: string) => holding("column", undefined, paragraph(text(value)));

test("BLK-RCT-6 `<MontiAdmin />`에서 `tabs`·`tab`과 `columns`·`column`을 글자 밑줄 탭·다단 그리드 모양 그대로 편집하고 원자적 탭 갱신·열 비율 조정이 동작한다", async () => {
	const { save } = await openPost([
		holding("tabs", { defaultValue: "첫 탭" }, tab("첫 탭", "첫 글"), tab("둘째 탭", "둘째 글")),
		holding("columns", { widths: "60,40" }, column("왼쪽"), column("오른쪽")),
	]);
	const panels = () =>
		[...document.querySelectorAll('.ProseMirror [data-monti-custom="tab"]')]
			.filter((each) => each.checkVisibility())
			.map((each) => each.textContent);
	await body().getByText("첫 글", { exact: true }).click();
	// BLK-RCT-6.1
	await expect.poll(panels).toEqual(["첫 글"]);
	await button("둘째 탭").click();
	// BLK-RCT-6.1
	await expect.poll(panels).toEqual(["둘째 글"]);
	// BLK-RCT-6.1
	await expect.poll(() => document.activeElement).toBe(body().element());
	await userEvent.keyboard("쓴 ");
	// BLK-RCT-6.1
	await expect.poll(panels).toEqual(["쓴 둘째 글"]);

	await button("첫 탭").click();
	await typeOver(field("탭 이름"), "바뀐 탭{Enter}");
	const [renamed] = await save();
	// BLK-RCT-6.1
	expect(shape(renamed ? [renamed] : [])).toEqual([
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
	// BLK-RCT-6.1
	await expect.poll(() => (field("탭 이름").query() as HTMLInputElement | null)?.value).toBe("새 탭 3");
	await userEvent.keyboard("셋째 글");
	// BLK-RCT-6.1
	await expect.poll(panels).toEqual(["셋째 글"]);
	await button("둘째 탭").click();
	await button("탭 삭제").click();
	// BLK-RCT-6.1
	await expect.poll(panels).toEqual(["첫 글"]);

	const cells = () =>
		[...document.querySelectorAll('.ProseMirror [data-monti-custom="column"]')].map((each) =>
			each.getBoundingClientRect(),
		);
	const [left, right] = cells();
	// BLK-RCT-6.2
	expect([left?.top === right?.top, (left?.right ?? 0) < (right?.left ?? 0)]).toEqual([true, true]);
	// BLK-RCT-6.2
	expect((left?.width ?? 0) / (right?.width ?? 1)).toBeCloseTo(1.5, 1);
	await typeOver(field("1번 열 비율"), "50{Enter}");
	await typeOver(field("2번 열 비율"), "50{Enter}");
	// BLK-RCT-6.2
	await expect.poll(() => cells().map(({ width }) => Math.round(width / (cells()[0]?.width ?? 1)))).toEqual([1, 1]);
	const [tabs, columns] = await save();
	// BLK-RCT-6.1
	expect(shape(tabs?.children)).toEqual([
		["tab", { label: "바뀐 탭" }, [["paragraph", {}, "첫 글"]]],
		["tab", { label: "새 탭 3" }, [["paragraph", {}, "셋째 글"]]],
	]);
	// BLK-RCT-6.2
	expect(columns?.attrs).toEqual({ widths: "50,50" });
	await button("열 추가").click();
	// BLK-RCT-6.2
	await expect.poll(() => new Set(cells().map(({ top }) => top)).size + cells().length).toBe(4);
	const [, grown] = await save();
	// BLK-RCT-6.2
	expect(shape(grown ? [grown] : [])).toEqual([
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

test("BLK-RCT-7 `발행본 보기`(`readOnly`)에서는 `editorComponents`와 `editorMarks`의 쓰기 컨트롤이 모두 숨겨지고 문서가 변경되지 않는다", async () => {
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
	// BLK-RCT-7.1
	await expect.poll(() => inBody(".monti-block-callout").dataset.tone).toBe("tip");
	// BLK-RCT-7.1
	expect([
		inBody(".monti-block-callout-title").textContent,
		inBody<HTMLDetailsElement>("details").open,
		inBody('[role="tab"][aria-selected="true"]').textContent,
		inBody(".monti-block-columns").style.getPropertyValue("--monti-columns"),
	]).toEqual(["제목", true, "둘째 탭", "minmax(0, 60fr) minmax(0, 40fr)"]);
	// BLK-RCT-7.1
	expect(document.querySelectorAll(".ProseMirror :is(input, textarea, button:not([role=tab]))").length).toBe(0);
	const panels = () =>
		[...document.querySelectorAll('.ProseMirror [data-monti-custom="tab"]')]
			.filter((each) => each.checkVisibility())
			.map((each) => each.textContent);
	// BLK-RCT-7.1
	expect(panels()).toEqual(["둘째 글"]);
	await page.getByRole("tab", { name: "첫 탭" }).click();
	// BLK-RCT-7.1
	await expect.poll(panels).toEqual(["첫 글"]);

	const before = shown();
	await page.getByText("빨강", { exact: true }).click();
	await page.getByText("설명", { exact: true }).dblClick();
	await userEvent.keyboard("쓰기");
	await new Promise((resolve) => setTimeout(resolve, 200));
	// BLK-RCT-7.2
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
	// BLK-RCT-7.2
	expect([shown(), saved]).toEqual([before, []]);
});
