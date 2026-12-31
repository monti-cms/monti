/// <reference types="@vitest/browser-playwright" />
import type { Block } from "@monti-cms/core";
import type { BlockRenderProps } from "@monti-cms/render";
import mermaid from "mermaid";
import { expect, onTestFinished, test, vi } from "vitest";
import { cdp, page, userEvent } from "vitest/browser";
import { block, code, holding } from "../__test__/docs";
import { mountDoc, openDoc, styleOf } from "./__test__/blog";
import { valueScale } from "./ui/chart-scale";
import { isSumPositive } from "./ui/exact-sum";

// 블로그의 비주얼 블록 4종.

type Find = Awaited<ReturnType<typeof openDoc>>;
const byLabel = (find: Find, name: string) => find(`[aria-label="${name}"]`)[0] as HTMLElement;

/** 시험하는 탭이 클립보드에 적을 수 있게 한다. */
async function allowClipboard() {
	const { targetInfo } = await cdp().send("Target.getTargetInfo");
	await cdp().send("Browser.grantPermissions", {
		browserContextId: targetInfo.browserContextId,
		permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
	});
}

const SiteCode = ({ children }: BlockRenderProps<Record<string, unknown>, string>) => (
	<pre data-site="">{children}</pre>
);
const files = (): Block =>
	holding(
		"codeExplorer",
		{ open: "./src//blocks.tsx" },
		code("config 코드", "src/config.ts"),
		code("blocks 코드", "src/blocks.tsx"),
		code("img 코드", "<img src=x>.ts"),
		code("bad 코드", "../bad.ts"),
	);

test("BLK-VIS-4 `<MontiDoc />`의 `CodeExplorer`가 파일 트리 탐색·데스크톱과 좁은 화면 접기 토글·복사·키보드 이동과 거절·오버라이드·빈 자식 경계를 처리한다", async () => {
	await page.viewport(1280, 900);
	const { find } = await mountDoc([files(), block("codeExplorer", undefined, { children: [] })], {
		codeBlock: SiteCode,
	});
	const shown = () => find(".monti-block-explorer-main [data-site]").filter((each) => each.checkVisibility());
	const visible = () => shown().map((each) => each.textContent);
	const names = () =>
		find('[role="treeitem"]')
			.filter((each) => each.checkVisibility())
			.map((each) => each.ariaLabel);
	const focused = () => document.activeElement?.getAttribute("aria-label");

	// BLK-VIS-4.1
	expect(find(".monti-block-explorer-main [data-site]").map((each) => each.textContent)).toEqual([
		"config 코드",
		"blocks 코드",
		"img 코드",
	]);
	// BLK-VIS-4.1
	expect([visible(), find("section[hidden]").length]).toEqual([["blocks 코드"], 2]);
	// BLK-VIS-4.3
	expect(
		find("[data-site]").map((each) => [each.textContent, each.closest(".monti-block-explorer-frame") === null]),
	).toEqual([
		["config 코드", false],
		["blocks 코드", false],
		["img 코드", false],
		["bad 코드", true],
	]);
	const frame = find(".monti-block-explorer-frame")[0]?.getBoundingClientRect();
	// BLK-VIS-4.3
	expect((find("[data-site]").at(-1)?.getBoundingClientRect().top ?? 0) >= (frame?.bottom ?? Infinity)).toBe(true);
	// BLK-VIS-4.3
	expect([names(), find("img").length, find(".monti-block-explorer").length]).toEqual([
		["src", "config.ts", "blocks.tsx", "<img src=x>.ts"],
		0,
		2,
	]);

	await allowClipboard();
	await userEvent.click(byLabel(find, "코드 복사"));
	const paper = document.body.appendChild(document.createElement("textarea"));
	onTestFinished(() => paper.remove());
	// BLK-VIS-4.1
	await expect.poll(() => find('[role="status"]')[0]?.textContent).toBe("복사했어요");
	paper.focus();
	await userEvent.paste();
	// BLK-VIS-4.1
	expect(paper.value).toBe("blocks 코드");

	const row = (name: string) => byLabel(find, name).querySelector("[data-row]") as HTMLElement;
	await userEvent.click(row("config.ts"));
	// BLK-VIS-4.1
	await expect.poll(visible).toEqual(["config 코드"]);
	await userEvent.click(row("src"));
	// BLK-VIS-4.1
	await expect.poll(names).toEqual(["src", "<img src=x>.ts"]);
	for (const [key, name, open] of [
		["{ArrowDown}", "<img src=x>.ts", "config 코드"],
		["{Enter}", "<img src=x>.ts", "img 코드"],
		["{Home}", "src", "img 코드"],
		["{ArrowRight}", "src", "img 코드"],
		["{ArrowRight}", "config.ts", "img 코드"],
		["{ArrowDown}", "blocks.tsx", "img 코드"],
		["{Enter}", "blocks.tsx", "blocks 코드"],
		["{ArrowUp}", "config.ts", "blocks 코드"],
		["{ArrowLeft}", "src", "blocks 코드"],
		["{End}", "<img src=x>.ts", "blocks 코드"],
	] as const) {
		await userEvent.keyboard(key);
		// BLK-VIS-4.1
		await expect.poll(() => [focused(), visible()]).toEqual([name, [open]]);
	}

	const toggle = () => find("[aria-controls][aria-expanded]")[0] as HTMLElement;
	const state = () => [toggle().ariaExpanded, find('[role="tree"]')[0]?.checkVisibility()];
	// BLK-VIS-4.2
	expect([
		state(),
		document.getElementById(toggle().getAttribute("aria-controls") ?? "")?.contains(byLabel(find, "src")),
	]).toEqual([["true", true], true]);
	await userEvent.click(toggle());
	// BLK-VIS-4.2
	await expect.poll(state).toEqual(["false", false]);
	await userEvent.click(toggle());
	// BLK-VIS-4.2
	await expect.poll(state).toEqual(["true", true]);
	await page.viewport(480, 800);
	// BLK-VIS-4.2
	await expect.poll(state).toEqual(["false", false]);
	const narrow = await mountDoc([files()]);
	// BLK-VIS-4.2
	expect(narrow.find('[role="tree"]')[0]?.checkVisibility()).toBe(false);
	await userEvent.click(toggle());
	// BLK-VIS-4.2
	await expect.poll(state).toEqual(["true", true]);
	await page.viewport(1280, 900);
});

const HTML = "<img src=x onerror=alert(1)>";
const chart = (type: string, ...lines: string[]) => block("chart", { source: [`chart ${type}`, ...lines].join("\n") });
const TWO = ["x 월", "series 새 글 | 새로 쓴 글 | chart-1", "series 고친 글 | 고친 글 | chart-2"];
const ROWS = ["data", "월 | 새 글 | 고친 글", "1월 | 10 | 4", "2월 | 30 | 12", "3월 | 20 | 8"];
const PIE = ["label 언어", "value 비율", "data", "언어 | 비율"];
const MANY = Array.from({ length: 140_000 }, (_, index) => (index % 2 ? -1 : 1));
/** 소수점 아래로 5만 자리인 `±1.00…01`과, 그것을 거의 지우는 정수 2,001개. */
const long = (sign: string, rest: string) => [
	`${sign}1.${"0".repeat(49_999)}1`,
	rest,
	...MANY.slice(0, 2000).map(String),
];
/** 그릴 것이 없는 값들: 더하면 `0`이거나 너무 작아 `0`으로 읽힌다. 그냥 더하면 오차가 남거나 넘친다. */
const CANCELED = [
	[5, -5],
	[6, 23, 1, -30],
	[0.7, 0.1, 0.1, -0.9],
	[0.1, 0.2, -0.3],
	[1e308, 1e308, -1e308, -1e308],
	[2 ** 54, -1, -(2 ** 54), 1],
	["36028797018963968", "-18014398509481984", "-18014398509481984"],
	["+.5", "5.E-1", "0x10", "0b1", "0o7", "-25"],
	["1e-999999999"],
	["1e308", "-1e308", "-1e-999999999"],
	MANY,
	long("-", "1"),
];
/** 합이 `0`보다 아주 조금 크거나 넘칠 만큼 큰 값들. */
const BARELY = [
	[Number.MAX_VALUE, 1],
	[0.5, -0.49999999999999994],
	[1, -1, Number.MIN_VALUE],
	["1e308", "-1e308", "1e-999999999"],
	["-36028797018963968", "18014398509481984", "18014398509481984", "1"],
];
const pies = (rows: readonly (readonly (number | string)[])[]) =>
	rows.map((values) => chart("pie", ...PIE, values.map((value, index) => `${index} | ${value}`).join("\n")));
const ONE = ["x 월", "series 글 | 글 | chart-1"];

test("BLK-VIS-5 `<MontiDoc />`의 `ChartBlock`이 4종 차트를 순수 SVG 도판 스타일로 렌더링하고 옵션·범례·호버 툴팁과 빈·특이 데이터·오류·XSS 경계를 처리한다", async () => {
	const find = await openDoc(
		chart("bar", ...TWO, "show-values", ...ROWS),
		chart("line", ...TWO, "hide-grid", "hide-y-axis", ...ROWS),
		chart("area", ...TWO, ...ROWS),
		chart("pie", ...PIE, "ko | 60", "en | 40"),
		chart("bar", ...ONE, "data", "월 | 글"),
		chart("pie", ...PIE, "ko | 0", "en | 0"),
		chart("line", ...ONE, "data", "월 | 글", "1월 | 50", "2월 | 50"),
		chart("bar", ...ONE, "color red", "legend top", "data", "월 | 글"),
		chart("bar", ...ONE, "data", "월 | 글", `${HTML} | 3`),
		...pies(CANCELED),
		...pies(BARELY),
	);
	const figures = find("figure");
	const [bar, line, area, pie, empty, zero, constant, html, ...rest] = figures;
	const [canceled, barely] = [rest.slice(0, CANCELED.length), rest.slice(CANCELED.length)];
	const texts = (figure: HTMLElement | undefined, selector: string) =>
		[...(figure?.querySelectorAll(selector) ?? [])].map((each) => each.textContent);
	const count = (figure: HTMLElement | undefined, selector: string) => texts(figure, selector).length;

	// BLK-VIS-5.1
	expect([bar, line, area, pie].map((each) => count(each, "svg"))).toEqual([1, 1, 1, 1]);
	// BLK-VIS-5.1
	expect([bar, line, area, pie, constant].map((each) => texts(each, "li"))).toEqual([
		["새로 쓴 글", "고친 글"],
		["새로 쓴 글", "고친 글"],
		["새로 쓴 글", "고친 글"],
		["ko", "en"],
		[],
	]);
	// BLK-VIS-5.1
	expect([
		count(bar, ".monti-block-chart-bar"),
		count(line, ".monti-block-chart-line"),
		count(area, ".monti-block-chart-area"),
		count(pie, ".monti-block-chart-slice"),
	]).toEqual([6, 2, 2, 2]);
	const slices = [...(pie?.querySelectorAll(".monti-block-chart-slice") ?? [])];
	// BLK-VIS-5.1
	expect(slices.map((each) => each.getAttribute("fill"))).toEqual([
		"var(--monti-chart-1, var(--chart-1))",
		"var(--monti-chart-2, var(--chart-2))",
	]);
	const grid = (figure: HTMLElement | undefined) => [...(figure?.querySelectorAll(".monti-block-chart-grid") ?? [])];
	// BLK-VIS-5.1
	expect([
		new Set(grid(bar).map((each) => each.getAttribute("stroke-dasharray"))),
		grid(bar).every((each) => each.getAttribute("y1") === each.getAttribute("y2")),
	]).toEqual([new Set(["2 4"]), true]);
	// BLK-VIS-5.1
	expect([texts(bar, "text").sort(), texts(line, "text"), grid(line).length]).toEqual([
		["0", "10", "20", "30", "10", "30", "20", "4", "12", "8", "1월", "2월", "3월"].sort(),
		["1월", "2월", "3월"],
		0,
	]);
	const centers = figures.slice(0, 4).map((each) => {
		const { left, right, width } = each.getBoundingClientRect();
		return [Math.round(left + right) === document.body.clientWidth, width];
	});
	// BLK-VIS-5.1
	expect([styleOf(bar, "border-width", "background-color"), centers]).toEqual([
		["0px", "rgba(0, 0, 0, 0)"],
		[
			[true, 640],
			[true, 640],
			[true, 640],
			[true, 384],
		],
	]);

	const tooltip = () => texts(bar, '[role="tooltip"]');
	// BLK-VIS-5.1
	expect(tooltip()).toEqual([]);
	await userEvent.hover(bar?.querySelectorAll(".monti-block-chart-bar")[1] as Element, { force: true });
	// BLK-VIS-5.1
	await expect.poll(tooltip).toEqual(["2월새로 쓴 글30고친 글12"]);
	await userEvent.unhover(bar as Element);
	// BLK-VIS-5.1
	await expect.poll(tooltip).toEqual([]);
	bar?.querySelector<HTMLElement>('button[tabindex="0"]')?.focus();
	await userEvent.keyboard("{Home}");
	// BLK-VIS-5.1
	await expect.poll(tooltip).toEqual(["1월새로 쓴 글10고친 글4"]);

	// BLK-VIS-5.2
	expect([empty, zero, ...canceled].map((each) => [each?.textContent, count(each, "svg")])).toEqual(
		[empty, zero, ...CANCELED].map(() => ["표시할 데이터가 없어요", 0]),
	);
	// BLK-VIS-5.2
	expect(barely.map((each) => count(each, ".monti-block-chart-slice"))).toEqual([1, 1, 1, 1, 2]);
	const { min, max } = valueScale(MANY);
	// BLK-VIS-5.2
	expect([min, max]).toEqual([-1, 1]);
	const start = performance.now();
	// BLK-VIS-5.2
	expect([isSumPositive(long("", "-1")), isSumPositive(long("-", "1"))]).toEqual([true, false]);
	// BLK-VIS-5.2
	expect(performance.now() - start).toBeLessThan(1000);
	// BLK-VIS-5.2
	expect(count(constant, ".monti-block-chart-line")).toBe(1);
	// BLK-VIS-5.2
	expect(
		find("figure *").flatMap((each) => [...each.attributes].filter(({ value }) => /NaN|Infinity/.test(value))),
	).toEqual([]);
	// BLK-VIS-5.2
	expect(find('[role="alert"]').map((each) => texts(each, "div").map((line) => line?.slice(0, 4)))).toEqual([
		["4줄: ", "5줄: "],
	]);
	// BLK-VIS-5.2
	expect([texts(html, ".monti-block-chart-label"), find("img").length]).toEqual([[HTML], 0]);
});

const math = (source: string) => block("math", { source });
const diagram = (source: string) => block("mermaid", { source });
const FIRST = "flowchart LR\n  A[초안] --> B[발행]";
const SECOND = "flowchart LR\n  C[검토] --> D[완료]";
const EVIL = 'flowchart LR\n  A["<script>window.__mmdXss=1</script>"] --> B\n  click A "javascript:alert(1)"';

test("BLK-VIS-6 `<MontiDoc />`의 `MathBlock`과 `MermaidBlock`이 KaTeX·Mermaid를 안전하게 렌더링하고 위험 명령·크기 상한·요청 경합·다중 인스턴스·언마운트 정리를 처리한다", async () => {
	const [broken, tooLong] = ["\\frac{1}{", "x".repeat(20_001)];
	const find = await openDoc(
		math("E = mc^2"),
		math(""),
		math("\\href{javascript:alert(1)}{click}"),
		math(broken),
		math(tooLong),
	);
	// BLK-VIS-6.1
	expect([find(".katex").length, find(".monti-block").length, find("math annotation")[0]?.textContent]).toEqual([
		2,
		4,
		"E = mc^2",
	]);
	// BLK-VIS-6.1
	expect(find("a").length).toBe(0);
	// BLK-VIS-6.1
	expect(find("pre > code").map((each) => each.textContent)).toEqual([broken, tooLong]);

	const post = await mountDoc(
		[FIRST, SECOND, EVIL, "flowchart ???", `flowchart LR\n${"A".repeat(50_000)}`].map(diagram),
	);
	const drawn = () => post.find(".monti-block-mermaid > svg");
	const alerts = () => post.find('[role="alert"]').map((each) => each.textContent ?? "");
	// BLK-VIS-6.2
	await expect.poll(() => [drawn().length, alerts().length], { timeout: 10_000 }).toEqual([3, 2]);
	const ids = post.find("[id]").map((each) => each.id);
	// BLK-VIS-6.2
	expect([new Set(drawn().map((each) => each.id)).size, new Set(ids).size]).toEqual([3, ids.length]);
	// BLK-VIS-6.2
	expect(
		drawn()
			.slice(0, 2)
			.map((each) => ["초안", "발행", "검토", "완료"].filter((word) => each.textContent?.includes(word))),
	).toEqual([
		["초안", "발행"],
		["검토", "완료"],
	]);
	const unsafe = () =>
		post
			.find("*")
			.filter(
				(each) =>
					each.localName === "script" ||
					[...each.attributes].some(({ name, value }) => name.startsWith("on") || /javascript:/i.test(value)),
			);
	// BLK-VIS-6.2
	expect([unsafe(), "__mmdXss" in window]).toEqual([[], false]);
	// BLK-VIS-6.2
	expect([
		alerts()[0]?.startsWith("1줄: "),
		alerts()[1]?.startsWith("50,000자"),
		/\bat \S+:\d+/.test(alerts().join()),
	]).toEqual([true, true, false]);
	const theme = document.head.appendChild(document.createElement("style"));
	onTestFinished(() => {
		theme.remove();
		document.documentElement.classList.remove("dark");
	});
	theme.textContent = ".dark { --background: #101820; --foreground: #f0f1f2; }";
	const colors = () => drawn().map((each) => styleOf(each.querySelector(".nodes") ?? undefined, "fill")[0]);
	// BLK-VIS-6.2
	expect(colors()).toEqual(Array.from({ length: 3 }, () => "rgb(0, 0, 0)"));
	document.documentElement.classList.add("dark");
	// BLK-VIS-6.2
	await expect.poll(colors).toEqual(Array.from({ length: 3 }, () => "rgb(240, 241, 242)"));
	// BLK-VIS-6.2
	expect(alerts().length).toBe(2);

	const answers = new Map<string, () => void>();
	const render = mermaid.render.bind(mermaid);
	const asked = vi.spyOn(mermaid, "render").mockImplementation(async (...args: Parameters<typeof render>) => {
		const result = await render(...args);
		await new Promise<void>((resolve) => answers.set(args[1], resolve));
		return result;
	});
	onTestFinished(() => asked.mockRestore());
	const racer = diagram(FIRST);
	const race = await mountDoc([racer]);
	const [frame] = race.find(".monti-block-mermaid");
	/** 같은 블록의 글만 바꾼다. */
	const swap = (source: string) => race.show([{ ...racer, attrs: { source } }]);
	const text = () => race.find("svg").map((each) => each.textContent?.includes("검토"));
	await vi.waitUntil(() => answers.has(FIRST));
	swap(SECOND);
	await vi.waitUntil(() => answers.has(SECOND));
	answers.get(SECOND)?.();
	// BLK-VIS-6.3
	await expect.poll(text).toEqual([true]);
	answers.get(FIRST)?.();
	await new Promise((resolve) => setTimeout(resolve, 50));
	// BLK-VIS-6.3
	expect([text(), race.find(".monti-block-mermaid")[0] === frame]).toEqual([[true], true]);

	answers.clear();
	swap(FIRST);
	await vi.waitUntil(() => answers.has(FIRST));
	race.unmount();
	answers.get(FIRST)?.();
	await new Promise((resolve) => setTimeout(resolve, 50));
	const id = String(asked.mock.lastCall?.[0]);
	// BLK-VIS-6.3
	expect([frame?.childElementCount, document.querySelectorAll(`[id*="${id}"]`).length]).toEqual([0, 0]);
});
