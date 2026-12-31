/// <reference types="@vitest/browser-playwright" />
import { createCodeBlock } from "@monti-cms/blocks/react";
import { expect, onTestFinished, test, vi } from "vitest";
import { cdp, page, userEvent } from "vitest/browser";
import { block, codeAs, effect, holding, text } from "../__test__/docs";
import { type CodeColors, DEFAULT_CODE_THEMES } from "../code/index";
import { allowClipboard, mountDoc, openDoc, pasted, styleOf } from "./__test__/blog";

// 블로그의 코드 블록.

type Find = Awaited<ReturnType<typeof openDoc>>;
const HTML = "<img src=x onerror=alert(1)>";
const tip = (note: string) => ({ type: "codeTip", text: note });
const isShown = (element: Element | undefined) => element?.checkVisibility() === true;
/** 문법 색이 두 테마 모두 담긴 조각이 있는 코드 블록의 수. */
const coloredIn = (find: Find) =>
	find(".monti-block-code").filter((each) =>
		each.querySelector('[data-token][style*="--shiki-light"][style*="--shiki-dark"]'),
	).length;
const colored = async (find: Find, count: number) => {
	await vi.waitUntil(() => coloredIn(find) === count, { timeout: 10_000 });
};

test("BLK-CUI-1 지연 하이라이트로 문법 색·제목 빵부스러기·실제 줄 번호·줄 효과 6종·접기·원문 펜스 표기를 그린다", async () => {
	const kinds = ["highlight", "focus", "plus", "minus", "warning", "error"];
	const lines = [...kinds.map((name, index) => effect(name, index, index + 1)), effect("collapse", 6, 8)];
	const rules = [{ scope: "document", name: "underline", pattern: "line9", flags: "" }];
	const source = Array.from({ length: 9 }, (_, index) => `const line${index + 1} = ${index};`).join("\n");
	const find = await openDoc(
		codeAs("b1", { title: "src/examples/showcase.ts", lineNumbers: true, lines, rules }, text(source)),
		codeAs("b2", { meta: 'title="raw.ts" lnum' }, text("const a = 1;\nconst b = 2; // [!code ++]")),
	);
	// BLK-CUI-1.1
	await expect.poll(() => coloredIn(find), { timeout: 10_000 }).toBe(2);
	const [light, dark] = [find('[data-token][style*="--shiki"]')[0]].map((each) =>
		["--shiki-light", "--shiki-dark"].map((name) => each?.style.getPropertyValue(name)),
	)[0];
	// BLK-CUI-1.1
	expect([light !== dark, find("u").map((each) => each.textContent)]).toEqual([true, ["line9"]]);

	const [first, second] = find(".monti-block-code");
	const attrOf = (figure: Element | undefined, name: string) =>
		[...(figure?.querySelectorAll(".monti-block-code-line") ?? [])].map((each) => each.getAttribute(name));
	// BLK-CUI-1.2
	expect(find("figcaption").map((each) => [each.textContent, each.querySelector("strong")?.textContent])).toEqual([
		["src/examples/showcase.ts", "showcase.ts"],
		["raw.ts", "raw.ts"],
	]);
	// BLK-CUI-1.2
	expect([attrOf(first, "data-line"), attrOf(first, "data-effect")]).toEqual([
		["1", "2", "3", "4", "5", "6", "7", "8", "9"],
		[...kinds, null, null, null],
	]);
	// BLK-CUI-1.2
	expect([
		attrOf(second, "data-line"),
		attrOf(second, "data-effect"),
		second?.querySelector("pre")?.textContent,
	]).toEqual([["1", "2"], [null, "plus"], "const a = 1;\nconst b = 2;"]);

	const eighth = () => find('[data-line="8"]')[0];
	// BLK-CUI-1.3
	expect(isShown(eighth())).toBe(false);
	await userEvent.click(find("summary")[0] as HTMLElement);
	// BLK-CUI-1.3
	await expect.poll(() => isShown(eighth())).toBe(true);
});

test("BLK-CUI-2 접힌 글자 펼치기·코드 안 툴팁 열기와 닫기·터치용 하단 주석 목록이 동작한다", async () => {
	const find = await openDoc(
		codeAs(
			"b1",
			{},
			text("run", { type: "bold" }),
			text("("),
			text("a, b", { type: "codeFold" }),
			text(").then", tip("끝나면 부른다")),
		),
	);
	await colored(find, 1);
	const code = () => find("code")[0]?.textContent;
	const folded = find("button[aria-expanded]")[0] as HTMLElement;
	// BLK-CUI-2.1
	expect([folded.textContent, folded.ariaExpanded, code()?.includes("a, b")]).toEqual(["…", "false", false]);
	await userEvent.click(folded);
	// BLK-CUI-2.1
	await expect
		.poll(() => [find("button[aria-expanded]")[0]?.ariaExpanded, code()?.includes("run(a, b")])
		.toEqual(["true", true]);

	const bubble = () => find('[role="tooltip"]')[0];
	find("[aria-describedby]")[0]?.focus();
	// BLK-CUI-2.2
	await expect.poll(() => [isShown(bubble()), bubble()?.textContent]).toEqual([true, "끝나면 부른다"]);
	await userEvent.keyboard("{Escape}");
	// BLK-CUI-2.2
	await expect.poll(() => isShown(bubble())).toBe(false);

	const notes = find('ol[aria-label="코드 주석"]')[0];
	const touch = (enabled: boolean) =>
		cdp().send("Emulation.setTouchEmulationEnabled", { enabled, ...(enabled ? { maxTouchPoints: 1 } : {}) });
	onTestFinished(() => touch(false).then(() => {}));
	await touch(true);
	// BLK-CUI-2.2
	await expect.poll(() => [isShown(notes), notes?.textContent]).toEqual([true, "끝나면 부른다"]);
});

test("BLK-CUI-3 복사 버튼을 누르면 지시자와 UI 기호를 뺀 순수 코드만 클립보드에 복사된다", async () => {
	const source = ["// @char fold {4-8}", '// @char Tooltip {8-9} text="설명"', "run(a, b); // [!code ++]", "end();"];
	const find = await openDoc(codeAs("b1", { lineNumbers: true }, text(source.join("\n"))));
	// BLK-CUI-3.1
	expect(find('code button, [role="tooltip"]').map((each) => each.textContent)).toEqual(["…", "설명"]);
	await allowClipboard();
	await userEvent.click(find('[aria-label="코드 복사"]')[0] as HTMLElement);
	await vi.waitUntil(() => find('[role="status"]')[0]?.textContent === "복사했어요");
	// BLK-CUI-3.1
	expect(await pasted()).toBe("run(a, b);\nend();");
});

test("BLK-CUI-4 `CodeExplorer` 안의 코드 블록은 중복 헤더·테두리·복사 버튼 없이 문법 색과 효과를 유지하고 탐색기 복사도 순수 코드를 복사한다", async () => {
	const file = (id: string, title: string) =>
		codeAs(id, { title, meta: "lnum" }, text(`const ${id} = 1; // [!code ++]\nrun();`));
	const find = await openDoc(
		holding("codeExplorer", undefined, file("app", "src/app.ts"), file("util", "src/util.ts")),
	);
	await colored(find, 2);
	const [app] = find(".monti-block-code");
	const inside = (selector: string) => [...(app?.querySelectorAll(selector) ?? [])];
	// BLK-CUI-4.1
	expect([
		inside("figcaption, [aria-label='코드 복사']").map(isShown),
		styleOf(app, "border-top-width", "border-left-width", "margin-top"),
		inside("[data-line]").map((each) => [each.getAttribute("data-line"), each.getAttribute("data-effect")]),
	]).toEqual([
		[false, false],
		["0px", "0px", "0px"],
		[
			["1", "plus"],
			["2", null],
		],
	]);
	await allowClipboard();
	const copy = find('[aria-label="코드 복사"]').filter(isShown);
	await userEvent.click(copy[0] as HTMLElement);
	await vi.waitUntil(() => find('[role="status"]').some((each) => each.textContent === "복사했어요"));
	// BLK-CUI-4.2
	expect([copy.length, await pasted()]).toEqual([1, "const app = 1;\nrun();"]);
});

test("BLK-CUI-5 코드 안 툴팁에 HTML 문자열이 들어 있어도 태그가 실행되지 않고 평문으로만 표시된다", async () => {
	const find = await openDoc(codeAs("b1", {}, text("run", tip(HTML))));
	find("[aria-describedby]")[0]?.focus();
	await vi.waitUntil(() => isShown(find('[role="tooltip"]')[0]));
	// BLK-CUI-5.1
	expect([find('[role="tooltip"]')[0]?.textContent, find("ol li")[0]?.textContent, find("img").length]).toEqual([
		HTML,
		HTML,
		0,
	]);
});

/** 언어마다 끝나는 때를 정할 수 있는 하이라이터. */
function heldColors() {
	const loaded = new Set<string>();
	const finish = new Map<string, () => void>();
	const colors: CodeColors = {
		has: (language) => loaded.has(language ?? ""),
		themes: DEFAULT_CODE_THEMES,
		load: (language) =>
			new Promise((resolve) => {
				finish.set(language, () => {
					loaded.add(language);
					resolve(true);
				});
			}),
		lines: (code, language) => [[{ text: code, light: language === "ts" ? "#111111" : "#222222" }]],
	};
	return { colors, finish };
}

test("BLK-CUI-6 언어를 빠르게 바꾸거나 컴포넌트를 내린 뒤 이전 언어 로드가 늦게 끝나도 최신 화면을 덮어쓰지 않는다", async () => {
	await page.viewport(1280, 900);
	const failures: unknown[] = [];
	const fail = (event: Event) => failures.push(event);
	for (const name of ["error", "unhandledrejection"]) {
		window.addEventListener(name, fail);
		onTestFinished(() => window.removeEventListener(name, fail));
	}
	const { colors, finish } = heldColors();
	const written = (language: string) => [
		{ ...block("codeBlock", { language }, { content: [text("run()")] }), id: "b1" },
	];
	const { find, show, unmount } = await mountDoc(written("ts"), { codeBlock: createCodeBlock(colors) });
	const color = () => find("[data-token]")[0]?.style.getPropertyValue("--shiki-light");
	const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
	await vi.waitUntil(() => finish.has("ts"));
	show(written("css"));
	await vi.waitUntil(() => finish.has("css"));
	finish.get("css")?.();
	// BLK-CUI-6.1
	await expect.poll(color).toBe("#222222");
	finish.get("ts")?.();
	await settle();
	// BLK-CUI-6.1
	expect(color()).toBe("#222222");

	show(written("json"));
	await vi.waitUntil(() => finish.has("json"));
	unmount();
	finish.get("json")?.();
	await settle();
	// BLK-CUI-6.2
	expect(failures).toEqual([]);
});
