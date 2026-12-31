/// <reference types="vite/client" />
/// <reference types="@vitest/browser-playwright" />
import { COLOR_NAMES } from "@monti-cms/blocks/react";
import { expect, test } from "vitest";
import { cdp, page, userEvent } from "vitest/browser";
import { block, holding, paragraph, text } from "../__test__/docs";
import { openDoc, styleOf } from "./__test__/blog";

// 블로그처럼 `<MontiDoc />`에 `components`와 `styles.css`를 연결해 그린다.

/** 화면 모드마다의 값. 시스템이 어두운 모드이면 사이트가 밝은 모드로 못 박지 않는 한 어둡다. */
async function inThemes<T>(read: () => T) {
	const { documentElement: html } = document;
	const system = (value: string) =>
		cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
	const light = read();
	html.classList.add("dark");
	const byClass = read();
	html.classList.remove("dark");
	html.dataset.theme = "dark";
	const byData = read();
	delete html.dataset.theme;
	await system("dark");
	const bySystem = read();
	html.dataset.theme = "light";
	const pinned = read();
	delete html.dataset.theme;
	await system("light");
	return { light, byClass, byData, bySystem, pinned };
}

/** `rgb()` 색 둘의 WCAG 대비. */
function contrast(...colors: string[]) {
	const [dim = 0, bright = 0] = colors
		.map((color) => {
			const [r = 0, g = 0, b = 0] = (color.match(/\d+/g) ?? []).map((each) => {
				const value = Number(each) / 255;
				return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		})
		.sort((one, other) => one - other);
	return (bright + 0.05) / (dim + 0.05);
}

const HTML = "<img src=x onerror=alert(1)>";
const column = (name: string) => holding("column", undefined, paragraph(text(name)));

test("BLK-BLG-1 콜아웃이 둥근 모서리와 톤 테두리로 그려지고 제목이 없으면 기본 이름표 없이 본문을 바로 놓는다", async () => {
	const find = await openDoc(
		holding("callout", { tone: "tip", title: "제목" }, paragraph(text("팁 본문"))),
		holding("callout", { tone: "info" }, paragraph(text("정보 본문"))),
		block("callout", { tone: "note" }),
		holding("callout", { tone: "__proto__" }, paragraph(text("모르는 종류"))),
	);
	const callouts = find('[role="note"]');
	// BLK-BLG-1.1
	expect(callouts.map((each) => each.dataset.tone)).toEqual(["tip", "info", "note", "note"]);
	// BLK-BLG-1.1
	expect(
		callouts.map((each) => styleOf(each, "border-left-width", "border-right-width", "border-top-left-radius")),
	).toEqual(callouts.map(() => ["1px", "1px", "10px"]));
	// BLK-BLG-1.2
	expect(callouts.map((each) => each.textContent)).toEqual(["제목팁 본문", "정보 본문", "", "모르는 종류"]);
	// BLK-BLG-1.3
	expect(callouts.map((each) => each.querySelectorAll(".monti-block-callout-body").length)).toEqual([1, 1, 0, 1]);
	const [icon, inside] = ["svg", "p"].map((name) => callouts[1]?.querySelector(name)?.getBoundingClientRect());
	// BLK-BLG-1.2
	expect([(icon?.right ?? 0) < (inside?.left ?? 0), (icon?.top ?? 0) < (inside?.bottom ?? 0)]).toEqual([true, true]);
	const tones = await inThemes(() => styleOf(callouts[0]?.querySelector("svg") ?? undefined, "color")[0]);
	// BLK-BLG-1.1
	expect(tones).toEqual({
		light: "oklch(0.55 0.13 155)",
		byClass: "oklch(0.73 0.13 155)",
		byData: "oklch(0.73 0.13 155)",
		bySystem: "oklch(0.73 0.13 155)",
		pinned: "oklch(0.55 0.13 155)",
	});
});

test("BLK-BLG-2 접기 블록이 위아래 구분선만 둔 네이티브 `<details>`로 초기 상태와 클릭 토글을 처리한다", async () => {
	const find = await openDoc(
		holding("collapsible", { title: "열린 글", defaultOpen: true }, paragraph(text("안쪽"))),
		holding("collapsible", { defaultOpen: false }, paragraph(text("숨은 글"))),
	);
	const details = find("details") as HTMLDetailsElement[];
	// BLK-BLG-2.1
	expect(details.map((each) => [each.open, each.querySelector("summary")?.textContent])).toEqual([
		[true, "열린 글"],
		[false, "펼치기"],
	]);
	// BLK-BLG-2.1
	expect(
		styleOf(details[0], "border-top-width", "border-bottom-width", "border-left-width", "border-right-width"),
	).toEqual(["1px", "1px", "0px", "0px"]);
	for (const each of details) await userEvent.click(each.querySelector("summary") as HTMLElement);
	// BLK-BLG-2.2
	expect(details.map((each) => each.open)).toEqual([false, true]);
});

test("BLK-BLG-3 다단 블록이 넓은 화면에서는 비율대로 나란히, 좁은 화면에서는 한 열로 배치되고 빈 자식과 잘못된 비율을 안전하게 처리한다", async () => {
	const find = await openDoc(
		holding("columns", { widths: "60,40" }, column("가"), column("나")),
		holding("columns", { widths: "1fr; color:red" }, column("다"), column("라")),
		block("columns", undefined, { children: [] }),
	);
	const grids = find(".monti-block-columns");
	const cells = (grid: HTMLElement | undefined) =>
		[...(grid?.children ?? [])].map((each) => each.getBoundingClientRect());
	const [wide, even] = [cells(grids[0]), cells(grids[1])];
	// BLK-BLG-3.1
	expect(grids.map((each) => each.style.getPropertyValue("--monti-columns"))).toEqual([
		"minmax(0, 60fr) minmax(0, 40fr)",
		"repeat(2, minmax(0, 1fr))",
		"",
	]);
	// BLK-BLG-3.1
	expect([wide, even].map(([one, other]) => one?.top === other?.top)).toEqual([true, true]);
	// BLK-BLG-3.1
	expect([wide, even].map(([one, other]) => (one?.width ?? 0) / (other?.width ?? 1))).toEqual([
		expect.closeTo(1.5, 2),
		expect.closeTo(1, 2),
	]);
	await page.viewport(600, 900);
	const [one, other] = cells(grids[0]);
	// BLK-BLG-3.2
	expect([one?.left === other?.left, (one?.bottom ?? 0) < (other?.top ?? 0)]).toEqual([true, true]);
	await page.viewport(1280, 900);
});

test("BLK-BLG-4 탭 블록이 상자 없는 글자 밑줄 탭으로 초기 탭·클릭·키보드 이동과 빈 탭 목록을 처리한다", async () => {
	const names = ["pnpm", "npm", "bun"];
	const find = await openDoc(
		holding(
			"tabs",
			{ defaultValue: "npm" },
			...names.map((label) => holding("tab", { label }, paragraph(text(`${label} 설치`)))),
		),
		block("tabs", undefined, { children: [] }),
	);
	const tabs = find('[role="tab"]');
	const panels = find('[role="tabpanel"]');
	/** 고른 탭, Tab 키로 들어갈 수 있는 탭, 보이는 패널. */
	const state = () => [
		tabs.filter((each) => each.ariaSelected === "true").map((each) => each.textContent),
		tabs.filter((each) => each.tabIndex === 0).map((each) => each.textContent),
		panels.filter((each) => !each.hidden && each.checkVisibility()).map((each) => each.textContent),
	];
	const on = (name: string) => [[name], [name], [`${name} 설치`]];

	// BLK-BLG-4.1
	expect(state()).toEqual(on("npm"));
	// BLK-BLG-4.1
	expect([panels.map((each) => each.textContent), panels.map((each) => each.hidden)]).toEqual([
		names.map((name) => `${name} 설치`),
		[true, false, true],
	]);
	// BLK-BLG-4.1
	expect(tabs.map((each) => document.getElementById(each.getAttribute("aria-controls") ?? ""))).toEqual(panels);
	const list = find('[role="tablist"]')[0];
	// BLK-BLG-4.1
	expect([
		styleOf(list, "border-bottom-width", "border-top-width", "border-left-width"),
		styleOf(panels[1], "border-width", "background-color"),
	]).toEqual([
		["1px", "0px", "0px"],
		["0px", "rgba(0, 0, 0, 0)"],
	]);

	tabs[1]?.focus();
	for (const [key, name] of [
		["{ArrowRight}", "bun"],
		["{Home}", "pnpm"],
		["{End}", "bun"],
	] as const) {
		await userEvent.keyboard(key);
		// BLK-BLG-4.2
		await expect.poll(state).toEqual(on(name));
		// BLK-BLG-4.2
		expect(document.activeElement?.textContent).toBe(name);
	}
	await userEvent.click(tabs[0] as HTMLElement);
	// BLK-BLG-4.2
	await expect.poll(state).toEqual(on("pnpm"));
	// BLK-BLG-4.2
	expect(find(".monti-block-tabs").map((each) => each.querySelectorAll('[role="tab"]').length)).toEqual([3, 0]);
});

test("BLK-BLG-5 툴팁 마크가 포커스·`Escape`로 여닫히고 HTML 문자열을 평문으로만 표시한다", async () => {
	const find = await openDoc(paragraph(text("설명", { type: "tooltip", text: HTML })));
	const trigger = find('[aria-describedby][tabindex="0"]')[0];
	const bubble = document.getElementById(trigger?.getAttribute("aria-describedby") ?? "");
	// BLK-BLG-5.1
	expect([bubble?.getAttribute("role"), bubble?.textContent, bubble?.checkVisibility()]).toEqual([
		"tooltip",
		HTML,
		false,
	]);
	trigger?.focus();
	// BLK-BLG-5.1
	await expect.poll(() => bubble?.checkVisibility()).toBe(true);
	await userEvent.keyboard("{Escape}");
	// BLK-BLG-5.1
	await expect.poll(() => bubble?.checkVisibility()).toBe(false);
	// BLK-BLG-5.2
	expect(find("img").length).toBe(0);

	const long = { type: "tooltip", text: "글자보다 훨씬 넓게 펼쳐지는 긴 설명입니다. ".repeat(3) };
	const findClipped = await openDoc(paragraph(text("왼끝", long)), paragraph(text("오른끝", long)));
	const [start, end] = findClipped("p");
	const box = start?.parentElement as HTMLElement;
	if (end) end.style.textAlign = "end";
	for (const width of [420, 240]) {
		box.style.cssText = `margin-left: 300px; width: ${width}px; overflow-x: hidden; padding-top: 120px`;
		for (const each of findClipped(".monti-block-tooltip")) {
			const tip = each.querySelector<HTMLElement>('[role="tooltip"]');
			const trigger = each.querySelector<HTMLElement>("[tabindex]");
			trigger?.blur();
			trigger?.focus();
			// BLK-BLG-5.1
			await expect.poll(() => tip?.checkVisibility()).toBe(true);
			const [inner, outer] = [tip?.getBoundingClientRect(), box.getBoundingClientRect()];
			// BLK-BLG-5.1
			expect([(inner?.left ?? 0) >= outer.left, (inner?.right ?? 0) <= outer.right]).toEqual([true, true]);
		}
	}
});

test("BLK-BLG-6 글자 색 마크가 라이트·다크 토큰으로 전환되고 허용 목록 밖 프로토타입 키는 무시한다", async () => {
	const find = await openDoc(
		paragraph(
			text("파랑", { type: "color", color: "blue", background: "yellow" }),
			text("모르는 색", { type: "color", color: "__proto__", background: "constructor" }),
		),
		paragraph(...COLOR_NAMES.map((name) => text(name, { type: "color", color: name, background: name }))),
	);
	const [colors, pairs] = [find(".monti-block-color").slice(0, 2), find(".monti-block-color").slice(2)];
	// BLK-BLG-6.2
	expect(colors.map((each) => ({ ...each.dataset }))).toEqual([{ color: "blue", background: "yellow" }, {}]);
	const faint = await inThemes(() =>
		pairs
			.filter((each) => contrast(...styleOf(each, "color", "background-color")) < 4.5)
			.map((each) => each.textContent),
	);
	// BLK-BLG-6.1
	expect([pairs.length, faint.light, faint.byClass]).toEqual([COLOR_NAMES.length, [], []]);
	const shown = await inThemes(() => styleOf(colors[0], "color", "background-color"));
	const [light, dark] = [
		["rgb(29, 78, 216)", "rgb(254, 243, 199)"],
		["rgb(96, 165, 250)", "rgb(69, 58, 18)"],
	];
	// BLK-BLG-6.1
	expect(shown).toEqual({ light, byClass: dark, byData: dark, bySystem: dark, pinned: light });
});
