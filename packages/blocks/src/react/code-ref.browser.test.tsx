/// <reference types="@vitest/browser-playwright" />
import { createComponents } from "@monti-cms/blocks/react";
import type { Block } from "@monti-cms/core";
import { expect, onTestFinished, test, vi } from "vitest";
import { cdp, page, userEvent } from "vitest/browser";
import { codeAs, effect, holding, paragraph, text } from "../__test__/docs";
import { mountDoc, openDoc } from "./__test__/blog";

// 글의 글자가 코드 줄을 가리키는 연결.

const HTML = "<img src=x onerror=alert(1)>";
const FIVE = ["one();", "two();", "three();", "four();", "five();"].join("\n");
const ref = (block: string, anchor = "c1", label = block) =>
	paragraph(text(`${label} 보기`, { type: "codeRef", block, anchor }));
/** 셋째 줄에 앵커가 달린 다섯 줄짜리 코드. */
const target = (id: string, attrs: object = {}, lines: object[] = []) =>
	codeAs(id, { ...attrs, lines: [effect("anchor", 2, 3, { id: "c1" }), ...lines] }, text(FIVE));
const spacer = (): Block[] => Array.from({ length: 60 }, () => paragraph(text("빈 줄")));

const inPage = (selector: string) => document.querySelector<HTMLElement>(selector) ?? undefined;
const buttonIn = (root: ParentNode, name: string) =>
	[...root.querySelectorAll("button")].find((each) => each.textContent === name) as HTMLElement;
const preview = () => inPage(".monti-block-code-popover");
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const leave = () => userEvent.hover(document.documentElement, { position: { x: 1270, y: 5 } });
const isInView = (element: Element | undefined) => {
	const { top = -1, bottom = Infinity } = element?.getBoundingClientRect() ?? {};
	return element?.checkVisibility() === true && top >= 0 && bottom <= window.innerHeight;
};
/** `element`를 감싼 접기들. */
const foldsAround = (element: Element | undefined) =>
	[...document.querySelectorAll("details")].filter((each) => element !== undefined && each.contains(element));
/** 강조된 코드 블록과 그 안에서 강조된 줄. */
const focused = () =>
	[...document.querySelectorAll<HTMLElement>("[data-code-block] pre[data-code-focus]")].map((pre) => {
		const { dataset } = pre.closest<HTMLElement>("[data-code-block]") ?? pre;
		const lines = [...pre.querySelectorAll("[data-focused]")].map((each) => each.textContent.trim());
		return [dataset.codeScope, dataset.codeBlock, ...lines];
	});

test("BLK-CRF-1 연결된 코드가 화면 안에 보이면 마우스를 올린 동안 그 줄만 강조하고 나머지 줄을 흐린다", async () => {
	const find = await openDoc(ref("b1"), target("b1"));
	await userEvent.hover(buttonIn(document, "b1 보기"));
	// BLK-CRF-1.1
	await expect.poll(focused).toEqual([[undefined, "b1", "three();"]]);
	await leave();
	// BLK-CRF-1.2
	await expect.poll(() => find("[data-code-focus], [data-focused]").length).toBe(0);

	// 확대(`transform: scale`)된 스크롤 상자 안에서 보이는 줄도 화면 안으로 판정해 강조한다.
	const scaled = await openDoc(ref("b2"), holding("callout", undefined, ...spacer().slice(0, 2), target("b2")));
	const box = scaled(".monti-block-callout")[0] as HTMLElement;
	Object.assign(box.style, {
		display: "block",
		boxSizing: "border-box",
		height: "200px",
		overflowY: "auto",
		transform: "scale(1.5)",
		transformOrigin: "top left",
	});
	const line = scaled('[data-code-block="b2"] [data-anchor]')[0] as HTMLElement;
	const boxRect = box.getBoundingClientRect();
	const lineRect = line.getBoundingClientRect();
	// BLK-CRF-1.1
	expect(lineRect.top).toBeGreaterThan(boxRect.top + box.clientHeight);
	// BLK-CRF-1.1
	expect(lineRect.bottom).toBeLessThan(boxRect.bottom);
	await userEvent.hover(buttonIn(document, "b2 보기"));
	// BLK-CRF-1.1
	await expect.poll(focused).toEqual([[undefined, "b2", "three();"]]);
	await leave();
	// BLK-CRF-1.2
	await expect.poll(() => scaled("[data-code-focus], [data-focused]").length).toBe(0);
});

test("BLK-CRF-2 데스크톱에서 화면 밖 코드의 미리보기를 열고 키보드·클릭으로 전체 보기를 눌러 숨긴 패널을 펼친 뒤 읽던 곳으로 돌아온다", async () => {
	const find = await openDoc(
		ref("b1"),
		ref("b2"),
		...spacer(),
		holding(
			"tabs",
			undefined,
			holding("tab", { label: "첫째" }, paragraph(text("첫째"))),
			holding(
				"tab",
				{ label: "둘째" },
				holding("collapsible", { title: "접은 코드" }, target("b1", {}, [effect("collapse", 1, 4)])),
			),
		),
		...spacer(),
		holding("codeExplorer", undefined, codeAs("b0", { title: "a.ts" }, text("a")), target("b2", { title: "b.ts" })),
		...spacer(),
		holding("callout", undefined, ...spacer(), ref("b3"), ...spacer(), target("b3"), ...spacer()),
		...spacer(),
		ref("b4"),
		holding("callout", undefined, ...spacer().slice(0, 6), target("b4"), ...spacer()),
		...spacer(),
	);
	const [box, clipped] = find(".monti-block-callout");
	Object.assign(box.style, { height: "400px", overflowY: "auto" });
	// 코드가 상자의 두꺼운 아래 테두리 뒤에 온다.
	Object.assign(clipped.style, { boxSizing: "content-box", height: "120px", overflowY: "auto" });
	clipped.style.borderBottom = "400px solid";
	clipped.scrollTop = 20;
	const scrolls = () => [window.scrollY, box.scrollTop, clipped.scrollTop];
	onTestFinished(() => window.scrollTo(0, 0));
	const isOpen = () => [preview()?.checkVisibility(), preview()?.querySelector("code")?.textContent];
	const opened = [true, "two();\nthree();\nfour();\n"];
	const trigger = buttonIn(document, "b1 보기");
	const inPreview = () => preview()?.contains(document.activeElement);
	await userEvent.tab();
	// BLK-CRF-2.1
	await expect.poll(() => [document.activeElement === trigger, ...isOpen()]).toEqual([true, ...opened]);
	for (const back of ["{Shift>}{Tab}{/Shift}", "{Escape}"]) {
		await userEvent.tab();
		// BLK-CRF-2.1
		expect(document.activeElement?.textContent).toBe("코드 전체 보기");
		await wait(400);
		// BLK-CRF-2.1
		expect([inPreview(), ...isOpen()]).toEqual([true, ...opened]);
		await userEvent.keyboard(back);
		await wait(400);
		// BLK-CRF-2.1
		expect([document.activeElement === trigger, preview() === undefined]).toEqual([true, back === "{Escape}"]);
	}
	await userEvent.tab();
	await userEvent.tab({ shift: true });
	await vi.waitUntil(() => preview());
	await userEvent.tab();
	await userEvent.tab();
	// BLK-CRF-2.1
	await expect.poll(() => [document.activeElement?.textContent, isOpen()]).toEqual(["b2 보기", opened]);
	await userEvent.tab({ shift: true });
	await wait(400);
	const keys: Record<string, string> = { b1: "{Tab}{Enter}", b2: "{Escape}{Enter}" };
	for (const id of ["b1", "b2", "b3", "b4"]) {
		const isKeyboard = id in keys;
		const from = buttonIn(document, `${id} 보기`);
		if (id === "b2") await userEvent.tab();
		if (!isKeyboard) {
			from.scrollIntoView({ block: "center" });
			await userEvent.hover(from);
		}
		const start = scrolls();
		// BLK-CRF-2.1
		await expect.poll(isOpen).toEqual(opened);
		const line = find(`[data-code-block="${id}"] [data-anchor]`)[0];
		// BLK-CRF-2.2
		expect([line?.checkVisibility(), isInView(line)]).toEqual([!isKeyboard, id === "b4"]);
		if (id === "b3") {
			from.focus({ preventScroll: true });
			await userEvent.tab();
			// BLK-CRF-2.1
			expect(inPreview()).toBe(true);
		}
		if (isKeyboard) await userEvent.keyboard(keys[id]);
		else await userEvent.click(buttonIn(preview() as HTMLElement, "코드 전체 보기"));
		// BLK-CRF-2.2
		await expect.poll(() => [isInView(line), preview()], { timeout: 5000 }).toEqual([true, undefined]);
		// BLK-CRF-2.2
		expect(foldsAround(line).map(({ open }) => open)).toEqual(id === "b1" ? [true, true] : []);
		// BLK-CRF-2.2
		expect(document.activeElement?.textContent === "읽던 곳으로").toBe(isKeyboard);
		// BLK-CRF-2.2
		if (id === "b4") await expect.poll(() => clipped.scrollTop > start[2]).toBe(true);
		if (isKeyboard) await userEvent.keyboard("{Enter}");
		else await userEvent.click(buttonIn(document, "읽던 곳으로"));
		const isBack = () => scrolls().every((each, index) => Math.abs(each - start[index]) <= 1);
		// BLK-CRF-2.3
		await expect
			.poll(() => [isBack(), buttonIn(document, "읽던 곳으로")], { timeout: 5000 })
			.toEqual([true, undefined]);
		// BLK-CRF-2.3
		expect(isKeyboard || start.every((each) => each > 0)).toBe(true);
		await leave();
	}
});

test("BLK-CRF-3 터치 기기에서 화면 밖 코드를 누르면 페이지를 움직이지 않고 미리보기 대화상자를 연다", async () => {
	const touch = (enabled: boolean) =>
		cdp().send("Emulation.setTouchEmulationEnabled", { enabled, ...(enabled ? { maxTouchPoints: 1 } : {}) });
	onTestFinished(() => touch(false).then(() => {}));
	await touch(true);
	await openDoc(ref("b1"), ...spacer(), target("b1"));
	await userEvent.click(buttonIn(document, "b1 보기"));
	const dialog = page.getByRole("dialog", { name: "연결된 코드" });
	// BLK-CRF-3.1
	await expect.poll(() => dialog.query()?.querySelector("code")?.textContent).toBe("two();\nthree();\nfour();\n");
	await wait(300);
	// BLK-CRF-3.1
	expect(window.scrollY).toBe(0);
});

test("BLK-CRF-4 대상이 없는 끊긴 코드 연결은 마운트 뒤 버튼 없이 일반 글자로만 표시된다", async () => {
	const find = await openDoc(ref("없는 블록"), paragraph(text("끝")));
	// BLK-CRF-4.1
	await expect.poll(() => [find("button").length, find("p")[0]?.innerHTML]).toEqual([0, "없는 블록 보기"]);
});

test("BLK-CRF-5 같은 페이지의 다른 문서와 번역 매핑 대상 블록이 격리되고 특수문자·줄바꿈 ID와 코드 안 HTML 문자열도 안전하게 처리한다", async () => {
	await page.viewport(1280, 900);
	const code = (id: string, value: string, ...anchors: string[]) =>
		codeAs(id, { lines: anchors.map((anchor) => effect("anchor", 0, 1, { id: anchor })) }, text(value));
	const blockLinks = { b_src: "b2", b2: "b_other" };
	await mountDoc(
		[
			ref("b2", "c2"),
			ref("b_src", "c2"),
			ref('b"1]', 'c"1]', "특수문자"),
			ref('b"1]', "line\n2", "줄바꿈"),
			ref('b"1]', "2", "조각"),
			code("b2", "mine", "c2"),
			code("b_other", "other", "c2"),
			...spacer(),
			code('b"1]', HTML, 'c"1]', "line\n2"),
		],
		createComponents({ scope: "doc-a", blockLinks }),
	);
	await mountDoc([code("b2", "theirs", "c2")], createComponents({ scope: "doc-b" }));
	for (const id of ["b2", "b_src"]) {
		await userEvent.hover(buttonIn(document, `${id} 보기`));
		// BLK-CRF-5.1
		await expect.poll(focused).toEqual([["doc-a", "b2", "mine"]]);
		await leave();
		await vi.waitUntil(() => focused().length === 0);
	}
	for (const label of ["특수문자", "줄바꿈"]) {
		await userEvent.hover(buttonIn(document, `${label} 보기`));
		// BLK-CRF-5.2
		await expect.poll(() => preview()?.querySelector("code")?.textContent).toBe(`${HTML}\n`);
		await leave();
		await vi.waitUntil(() => !preview());
	}
	const fragment = page.getByText("조각 보기");
	// BLK-CRF-5.2
	expect([fragment.query()?.tagName, buttonIn(document, "조각 보기")]).toEqual(["P", undefined]);
	await userEvent.hover(buttonIn(document, "특수문자 보기"));
	await vi.waitUntil(() => preview());
	// BLK-CRF-5.2
	expect(document.querySelectorAll("img").length).toBe(0);
});
