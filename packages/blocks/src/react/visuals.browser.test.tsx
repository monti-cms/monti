/// <reference types="@vitest/browser-playwright" />
import type { Block } from "@monti-cms/core";
import type { BlockRenderProps } from "@monti-cms/render";
import mermaid from "mermaid";
import { expect, onTestFinished, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { block, code, holding } from "../__test__/docs";
import { allowClipboard, mountDoc, openDoc, pasted, styleOf } from "./__test__/blog";
import { valueScale } from "./ui/chart-scale";
import { isSumPositive } from "./ui/exact-sum";

// 블로그의 비주얼 블록 4종.

type Find = Awaited<ReturnType<typeof openDoc>>;
const byLabel = (find: Find, name: string) => find(`[aria-label="${name}"]`)[0] as HTMLElement;

const SiteCode = ({ children }: BlockRenderProps<Record<string, unknown>, string>) => (
	<pre data-site="">{children}</pre>
);
const CONFIG = code("config 코드", "src/config.ts");
const BLOCKS = code("blocks 코드", "src/blocks.tsx");
const explorer = (...files: Block[]) => holding("codeExplorer", { open: "./src//blocks.tsx" }, ...files);

test("BLK-CEX-1 `CodeExplorer`가 초기 `open` 파일을 열고 클릭·폴더 접기·키보드 탐색·복사를 처리한다", async () => {
	await page.viewport(1280, 900);
	const { find } = await mountDoc([explorer(CONFIG, BLOCKS, code("읽을거리", "README.md"))], { codeBlock: SiteCode });
	const visible = () =>
		find(".monti-block-explorer-main [data-site]")
			.filter((each) => each.checkVisibility())
			.map((each) => each.textContent);
	const names = () =>
		find('[role="treeitem"]')
			.filter((each) => each.checkVisibility())
			.map((each) => each.ariaLabel);
	const focused = () => document.activeElement?.getAttribute("aria-label");

	// BLK-CEX-1.1
	expect(find(".monti-block-explorer-main [data-site]").map((each) => each.textContent)).toEqual([
		"config 코드",
		"blocks 코드",
		"읽을거리",
	]);
	// BLK-CEX-1.1
	expect([visible(), find("section[hidden]").length]).toEqual([["blocks 코드"], 2]);

	await allowClipboard();
	await userEvent.click(byLabel(find, "코드 복사"));
	// BLK-CEX-1.2
	await expect.poll(() => find('[role="status"]')[0]?.textContent).toBe("복사했어요");
	// BLK-CEX-1.2
	expect(await pasted()).toBe("blocks 코드");

	const row = (name: string) => byLabel(find, name).querySelector("[data-row]") as HTMLElement;
	await userEvent.click(row("config.ts"));
	// BLK-CEX-1.2
	await expect.poll(visible).toEqual(["config 코드"]);
	await userEvent.click(row("src"));
	// BLK-CEX-1.2
	await expect.poll(names).toEqual(["src", "README.md"]);
	for (const [key, name, open] of [
		["{ArrowDown}", "README.md", "config 코드"],
		["{Enter}", "README.md", "읽을거리"],
		["{Home}", "src", "읽을거리"],
		["{ArrowRight}", "src", "읽을거리"],
		["{ArrowRight}", "config.ts", "읽을거리"],
		["{ArrowDown}", "blocks.tsx", "읽을거리"],
		["{Enter}", "blocks.tsx", "blocks 코드"],
		["{ArrowUp}", "config.ts", "blocks 코드"],
		["{ArrowLeft}", "src", "blocks 코드"],
		["{End}", "README.md", "blocks 코드"],
	] as const) {
		await userEvent.keyboard(key);
		// BLK-CEX-1.2
		await expect.poll(() => [focused(), visible()]).toEqual([name, [open]]);
	}
});

test("BLK-CEX-2 데스크톱과 좁은 화면 모두 토글 버튼으로 파일 트리를 접고 펼칠 수 있다", async () => {
	await page.viewport(1280, 900);
	onTestFinished(() => page.viewport(1280, 900));
	const { find } = await mountDoc([explorer(CONFIG, BLOCKS)]);
	const toggle = () => find("[aria-controls][aria-expanded]")[0] as HTMLElement;
	const state = () => [toggle().ariaExpanded, find('[role="tree"]')[0]?.checkVisibility()];
	// BLK-CEX-2.1
	expect([
		state(),
		document.getElementById(toggle().getAttribute("aria-controls") ?? "")?.contains(byLabel(find, "src")),
	]).toEqual([["true", true], true]);
	await userEvent.click(toggle());
	// BLK-CEX-2.1
	await expect.poll(state).toEqual(["false", false]);
	await userEvent.click(toggle());
	// BLK-CEX-2.1
	await expect.poll(state).toEqual(["true", true]);
	await page.viewport(480, 800);
	// BLK-CEX-2.2
	await expect.poll(state).toEqual(["false", false]);
	const narrow = await mountDoc([explorer(CONFIG, BLOCKS)]);
	// BLK-CEX-2.2
	expect(narrow.find('[role="tree"]')[0]?.checkVisibility()).toBe(false);
	await userEvent.click(toggle());
	// BLK-CEX-2.2
	await expect.poll(state).toEqual(["true", true]);
});

test("BLK-CEX-3 사이트 `codeBlock` 오버라이드와 거절된 파일이 보존되고 HTML 경로와 빈 자식도 안전하게 렌더링된다", async () => {
	await page.viewport(1280, 900);
	const files = [CONFIG, BLOCKS, code("img 코드", "<img src=x>.ts"), code("bad 코드", "../bad.ts")];
	const { find } = await mountDoc([explorer(...files), block("codeExplorer", undefined, { children: [] })], {
		codeBlock: SiteCode,
	});
	const names = find('[role="treeitem"]')
		.filter((each) => each.checkVisibility())
		.map((each) => each.ariaLabel);
	// BLK-CEX-3.1
	expect([names, find("img").length]).toEqual([["src", "config.ts", "blocks.tsx", "<img src=x>.ts"], 0]);
	const panels = find("[data-site]").map((each) => [
		each.textContent,
		each.closest(".monti-block-explorer-frame") === null,
	]);
	// BLK-CEX-3.1
	expect(panels.slice(0, 3)).toEqual([
		["config 코드", false],
		["blocks 코드", false],
		["img 코드", false],
	]);
	// BLK-CEX-3.2
	expect(panels.slice(3)).toEqual([["bad 코드", true]]);
	const frame = find(".monti-block-explorer-frame")[0]?.getBoundingClientRect();
	// BLK-CEX-3.2
	expect((find("[data-site]").at(-1)?.getBoundingClientRect().top ?? 0) >= (frame?.bottom ?? Infinity)).toBe(true);
	// BLK-CEX-3.2
	expect(find(".monti-block-explorer").length).toBe(2);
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

type Figure = HTMLElement | undefined;
const textsIn = (figure: Figure, selector: string) =>
	[...(figure?.querySelectorAll(selector) ?? [])].map((each) => each.textContent);
const countIn = (figure: Figure, selector: string) => textsIn(figure, selector).length;

test("BLK-CBK-1 4종 차트가 순수 SVG 도판 스타일로 그려지고 옵션·범례·호버 툴팁이 동작한다", async () => {
	const find = await openDoc(
		chart("bar", ...TWO, "show-values", ...ROWS),
		chart("line", ...TWO, "hide-grid", "hide-y-axis", ...ROWS),
		chart("area", ...TWO, ...ROWS),
		chart("pie", ...PIE, "ko | 60", "en | 40"),
	);
	const figures = find("figure");
	const [bar, line, area, pie] = figures;

	// BLK-CBK-1.1
	expect([bar, line, area, pie].map((each) => countIn(each, "svg"))).toEqual([1, 1, 1, 1]);
	// BLK-CBK-1.1
	expect([bar, line, area, pie].map((each) => textsIn(each, "li"))).toEqual([
		["새로 쓴 글", "고친 글"],
		["새로 쓴 글", "고친 글"],
		["새로 쓴 글", "고친 글"],
		["ko", "en"],
	]);
	// BLK-CBK-1.1
	expect([
		countIn(bar, ".monti-block-chart-bar"),
		countIn(line, ".monti-block-chart-line"),
		countIn(area, ".monti-block-chart-area"),
		countIn(pie, ".monti-block-chart-slice"),
	]).toEqual([6, 2, 2, 2]);
	const slices = [...(pie?.querySelectorAll(".monti-block-chart-slice") ?? [])];
	// BLK-CBK-1.1
	expect(slices.map((each) => each.getAttribute("fill"))).toEqual([
		"var(--monti-chart-1, var(--chart-1))",
		"var(--monti-chart-2, var(--chart-2))",
	]);
	const grid = (figure: HTMLElement | undefined) => [...(figure?.querySelectorAll(".monti-block-chart-grid") ?? [])];
	// BLK-CBK-1.2
	expect([
		new Set(grid(bar).map((each) => each.getAttribute("stroke-dasharray"))),
		grid(bar).every((each) => each.getAttribute("y1") === each.getAttribute("y2")),
	]).toEqual([new Set(["2 4"]), true]);
	// BLK-CBK-1.2
	expect([textsIn(bar, "text").sort(), textsIn(line, "text"), grid(line).length]).toEqual([
		["0", "10", "20", "30", "10", "30", "20", "4", "12", "8", "1월", "2월", "3월"].sort(),
		["1월", "2월", "3월"],
		0,
	]);
	const centers = figures.map((each) => {
		const { left, right, width } = each.getBoundingClientRect();
		return [Math.round(left + right) === document.body.clientWidth, width];
	});
	// BLK-CBK-1.1
	expect([styleOf(bar, "border-width", "background-color"), centers]).toEqual([
		["0px", "rgba(0, 0, 0, 0)"],
		[
			[true, 640],
			[true, 640],
			[true, 640],
			[true, 384],
		],
	]);

	const tooltip = () => textsIn(bar, '[role="tooltip"]');
	// BLK-CBK-1.2
	expect(tooltip()).toEqual([]);
	await userEvent.hover(bar?.querySelectorAll(".monti-block-chart-bar")[1] as Element, { force: true });
	// BLK-CBK-1.2
	await expect.poll(tooltip).toEqual(["2월새로 쓴 글30고친 글12"]);
	await userEvent.unhover(bar as Element);
	// BLK-CBK-1.2
	await expect.poll(tooltip).toEqual([]);
	bar?.querySelector<HTMLElement>('button[tabindex="0"]')?.focus();
	await userEvent.keyboard("{Home}");
	// BLK-CBK-1.2
	await expect.poll(tooltip).toEqual(["1월새로 쓴 글10고친 글4"]);
});

test("BLK-CBK-2 빈 데이터·합계 0 이하 파이·상수 계열과 대용량·극단 수치에서도 오류나 비유한 좌표 없이 렌더링된다", async () => {
	const find = await openDoc(
		chart("line", ...ONE, "data", "월 | 글", "1월 | 50", "2월 | 50"),
		...pies(BARELY),
		chart("bar", ...ONE, "data", "월 | 글"),
		chart("pie", ...PIE, "ko | 0", "en | 0"),
		...pies(CANCELED),
	);
	const [constant, ...rest] = find("figure");
	const [barely, empty] = [rest.slice(0, BARELY.length), rest.slice(BARELY.length)];

	// BLK-CBK-2.1
	expect(empty.map((each) => [each.textContent, countIn(each, "svg")])).toEqual(
		[null, null, ...CANCELED].map(() => ["표시할 데이터가 없어요", 0]),
	);
	// BLK-CBK-2.1
	expect(
		find("figure *").flatMap((each) => [...each.attributes].filter(({ value }) => /NaN|Infinity/.test(value))),
	).toEqual([]);
	// BLK-CBK-2.2
	expect(barely.map((each) => countIn(each, ".monti-block-chart-slice"))).toEqual([1, 1, 1, 1, 2]);
	const { min, max } = valueScale(MANY);
	// BLK-CBK-2.2
	expect([min, max]).toEqual([-1, 1]);
	const start = performance.now();
	// BLK-CBK-2.2
	expect([isSumPositive(long("", "-1")), isSumPositive(long("-", "1"))]).toEqual([true, false]);
	// BLK-CBK-2.2
	expect(performance.now() - start).toBeLessThan(1000);
	// BLK-CBK-2.2
	expect(countIn(constant, ".monti-block-chart-line")).toBe(1);
});

test("BLK-CBK-3 문법 오류 차트는 줄 번호별 오류 안내를 표시하고 HTML 라벨은 평문으로만 그린다", async () => {
	const find = await openDoc(
		chart("bar", ...ONE, "color red", "legend top", "data", "월 | 글"),
		chart("bar", ...ONE, "data", "월 | 글", `${HTML} | 3`),
	);
	// BLK-CBK-3.1
	expect(find('[role="alert"]').map((each) => textsIn(each, "div").map((line) => line?.slice(0, 4)))).toEqual([
		["4줄: ", "5줄: "],
	]);
	// BLK-CBK-3.2
	expect([textsIn(find("figure")[0], ".monti-block-chart-label"), find("img").length]).toEqual([[HTML], 0]);
});

const math = (source: string) => block("math", { source });
const diagram = (source: string) => block("mermaid", { source });
const FIRST = "flowchart LR\n  A[초안] --> B[발행]";
const SECOND = "flowchart LR\n  C[검토] --> D[완료]";
const EVIL = 'flowchart LR\n  A["<script>window.__mmdXss=1</script>"] --> B\n  click A "javascript:alert(1)"';

/** 다이어그램들을 그려 `drawn`개가 그려지고 `failed`개가 거절될 때까지 기다린다. */
async function openDiagrams(sources: string[], drawn: number, failed: number) {
	const { find } = await mountDoc(sources.map(diagram));
	const svgs = () => find(".monti-block-mermaid > svg");
	const alerts = () => find('[role="alert"]').map((each) => each.textContent ?? "");
	await vi.waitUntil(() => svgs().length === drawn && alerts().length === failed, { timeout: 10_000 });
	return { find, svgs, alerts };
}

test("BLK-MTH-1 정상 수식은 KaTeX로 렌더링되고 빈 수식은 출력되지 않는다", async () => {
	const find = await openDoc(math("E = mc^2"), math(""));
	// BLK-MTH-1.1
	expect([find(".katex").length, find(".monti-block").length, find("math annotation")[0]?.textContent]).toEqual([
		1,
		1,
		"E = mc^2",
	]);
});

test("BLK-MTH-2 위험한 수식 명령은 실행 가능한 링크를 만들지 않고 문법 오류와 길이 상한 초과는 원문 폴백으로 표시한다", async () => {
	const [broken, tooLong] = ["\\frac{1}{", "x".repeat(20_001)];
	const find = await openDoc(math("\\href{javascript:alert(1)}{click}"), math(broken), math(tooLong));
	// BLK-MTH-2.1
	expect([find(".katex").length, find("a").length]).toEqual([1, 0]);
	// BLK-MTH-2.2
	expect(find("pre > code").map((each) => each.textContent)).toEqual([broken, tooLong]);
});

test("BLK-MMD-1 여러 Mermaid 다이어그램이 독립적으로 그려지고 다크 테마 전환 시 함께 갱신된다", async () => {
	const { find, svgs, alerts } = await openDiagrams([FIRST, SECOND], 2, 0);
	const ids = find("[id]").map((each) => each.id);
	// BLK-MMD-1.1
	expect([new Set(svgs().map((each) => each.id)).size, new Set(ids).size]).toEqual([2, ids.length]);
	// BLK-MMD-1.1
	expect(
		svgs().map((each) => ["초안", "발행", "검토", "완료"].filter((word) => each.textContent?.includes(word))),
	).toEqual([
		["초안", "발행"],
		["검토", "완료"],
	]);
	const theme = document.head.appendChild(document.createElement("style"));
	onTestFinished(() => {
		theme.remove();
		document.documentElement.classList.remove("dark");
	});
	theme.textContent = ".dark { --background: #101820; --foreground: #f0f1f2; }";
	const colors = () => svgs().map((each) => styleOf(each.querySelector(".nodes") ?? undefined, "fill")[0]);
	// BLK-MMD-1.1
	expect(colors()).toEqual(Array.from({ length: 2 }, () => "rgb(0, 0, 0)"));
	document.documentElement.classList.add("dark");
	// BLK-MMD-1.1
	await expect.poll(colors).toEqual(Array.from({ length: 2 }, () => "rgb(240, 241, 242)"));
	// BLK-MMD-1.1
	expect(alerts()).toEqual([]);
});

test("BLK-MMD-2 위험한 Mermaid 입력은 스크립트와 이벤트를 차단하고 문법 오류와 길이 상한 초과는 평문 오류를 표시한다", async () => {
	const { find, alerts } = await openDiagrams([EVIL, "flowchart ???", `flowchart LR\n${"A".repeat(50_000)}`], 1, 2);
	const unsafe = find("*").filter(
		(each) =>
			each.localName === "script" ||
			[...each.attributes].some(({ name, value }) => name.startsWith("on") || /javascript:/i.test(value)),
	);
	// BLK-MMD-2.1
	expect([unsafe, "__mmdXss" in window]).toEqual([[], false]);
	// BLK-MMD-2.2
	expect([
		alerts()[0]?.startsWith("1줄: "),
		alerts()[1]?.startsWith("50,000자"),
		/\bat \S+:\d+/.test(alerts().join()),
	]).toEqual([true, true, false]);
});

test("BLK-MMD-3 Mermaid 요청이 역순으로 끝나거나 언마운트 뒤 완료되어도 화면과 임시 DOM을 오염시키지 않는다", async () => {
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
	// BLK-MMD-3.1
	await expect.poll(text).toEqual([true]);
	answers.get(FIRST)?.();
	await new Promise((resolve) => setTimeout(resolve, 50));
	// BLK-MMD-3.1
	expect([text(), race.find(".monti-block-mermaid")[0] === frame]).toEqual([[true], true]);

	answers.clear();
	swap(FIRST);
	await vi.waitUntil(() => answers.has(FIRST));
	race.unmount();
	answers.get(FIRST)?.();
	await new Promise((resolve) => setTimeout(resolve, 50));
	const id = String(asked.mock.lastCall?.[0]);
	// BLK-MMD-3.2
	expect([frame?.childElementCount, document.querySelectorAll(`[id*="${id}"]`).length]).toEqual([0, 0]);
});
