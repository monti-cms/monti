import type { Block } from "@monti-cms/core";
import { expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { block, code, holding, paragraph, text } from "../__test__/docs";
import { button, inBody, openPost, openPublished } from "./__test__/admin";

// 공개 `<MontiAdmin />`에 연결한 비주얼 블록 4종의 편집기.

const field = (name: string) => page.getByRole("textbox", { name, exact: true });
const inEditor = (selector: string) => [...document.querySelectorAll<HTMLElement>(`.ProseMirror ${selector}`)];
const isShown = (selector: string) => inEditor(selector).some((each) => each.checkVisibility());

/** 탐색기의 `open`과, 자식마다의 경로와 코드. */
const explorerIn = ([explorer]: Block[]) => [
	explorer?.attrs?.open,
	(explorer?.children ?? []).map(({ attrs, content }) => [
		attrs?.title,
		(content ?? []).map((each) => ("text" in each ? each.text : "")).join(""),
	]),
];

/** 트리의 파일을 누른다. */
const pick = (name: string) => userEvent.click(inBody(`[aria-label="${name}"] > [data-row]`));
const codes = () => inEditor("[data-monti-code] pre").filter((each) => each.checkVisibility());
const shown = () => codes().map((each) => each.textContent);
const path = () => (field("파일 경로").query() as HTMLInputElement | null)?.value;
const rename = async (value: string) => {
	await field("파일 경로").fill(value);
	await userEvent.keyboard("{Enter}");
};
const undo = () => button("되돌리기").click();
const isStarOff = () => (button("처음 열 파일").element() as HTMLButtonElement).disabled;
const CONFIG = code("config", "src/config.ts");
const BLOCKS = code("blocks", "src/blocks.tsx");
const REJECTED = [code("dup", "./src//config.ts"), code("bad", "../bad.ts")];
const explorer = (...files: Block[]) => holding("codeExplorer", { open: "src/config.ts" }, ...files);

test("BLK-VED-1 `CodeExplorerEditor`에서 파일 전환·트리 접기·빈 파일과 거절 파일 편집이 동작하고 중복 거절 수정이 기본 파일을 건드리지 않는다", async () => {
	const { save } = await openPost([explorer(CONFIG, BLOCKS, ...REJECTED)]);
	const saved = async () => explorerIn(await save());

	// BLK-VED-1.1
	await expect.poll(shown).toEqual(["config"]);
	await pick("blocks.tsx");
	// BLK-VED-1.1
	await expect.poll(shown).toEqual(["blocks"]);
	await userEvent.keyboard("쓴 ");
	// BLK-VED-1.1
	await expect.poll(shown).toEqual(["쓴 blocks"]);
	await userEvent.click(inBody('[aria-label="src"] > [data-row]'));
	await userEvent.keyboard("{ArrowRight}{ArrowRight}");
	// BLK-VED-1.1
	await expect.poll(() => document.activeElement?.ariaLabel).toBe("config.ts");
	await button("파일 트리 접기").click();
	// BLK-VED-1.1
	await expect.poll(() => isShown("[role=tree]")).toBe(false);
	await button("파일 트리 펼치기").click();
	// BLK-VED-1.1
	await expect.poll(() => isShown("[role=tree]")).toBe(true);

	const [config, written] = [
		["src/config.ts", "config"],
		["src/blocks.tsx", "쓴 blocks"],
	];
	await button("../bad.ts").click();
	// BLK-VED-1.2
	await expect.poll(() => [path(), shown(), isStarOff()]).toEqual(["../bad.ts", ["bad"], true]);
	await button("./src//config.ts").click();
	// BLK-VED-1.2
	await expect.poll(() => [path(), shown(), isStarOff()]).toEqual(["./src//config.ts", ["dup"], true]);
	await rename("src/dup.ts");
	// BLK-VED-1.2
	expect(await saved()).toEqual(["src/config.ts", [config, written, ["src/dup.ts", "dup"], ["../bad.ts", "bad"]]]);
	await rename("./src//config.ts");
	// BLK-VED-1.2
	await expect.poll(isStarOff).toBe(true);
	await button("파일 삭제").click();
	// BLK-VED-1.2
	expect(await saved()).toEqual(["src/config.ts", [config, written, ["../bad.ts", "bad"]]]);
	await button("../bad.ts").click();
	await rename("src/fixed.ts");
	const fixed = ["src/fixed.ts", "bad"];
	// BLK-VED-1.1
	expect(await saved()).toEqual(["src/config.ts", [config, written, fixed]]);
	await button("파일 추가").click();
	// BLK-VED-1.1
	await expect.poll(() => [path(), shown()]).toEqual(["file-4.ts", [""]]);
	await userEvent.keyboard("새");
	// BLK-VED-1.1
	expect(await saved()).toEqual(["src/config.ts", [config, written, fixed, ["file-4.ts", "새"]]]);
});

test("BLK-VED-2 `CodeExplorerEditor`의 기본 파일 이름 수정·파일 추가·기본 파일 지정·삭제가 저장되고 각 단계를 한 번에 되돌릴 수 있다", async () => {
	const { save } = await openPost([explorer(CONFIG, BLOCKS)]);
	const saved = async () => explorerIn(await save());
	const [config, blocks] = [
		["src/config.ts", "config"],
		["src/blocks.tsx", "blocks"],
	];
	const first = ["src/config.ts", [config, blocks]];

	// BLK-VED-2.1
	await expect.poll(path).toBe("src/config.ts");
	await rename("src/site.ts");
	// BLK-VED-2.1
	expect(await saved()).toEqual(["src/site.ts", [["src/site.ts", "config"], blocks]]);
	await undo();
	// BLK-VED-2.2
	expect(await saved()).toEqual(first);

	await button("파일 추가").click();
	// BLK-VED-2.1
	expect(await saved()).toEqual(["src/config.ts", [config, blocks, ["file-3.ts", ""]]]);
	await undo();
	// BLK-VED-2.2
	expect(await saved()).toEqual(first);

	await pick("blocks.tsx");
	// BLK-VED-2.1
	await expect.poll(path).toBe("src/blocks.tsx");
	await button("처음 열 파일").click();
	// BLK-VED-2.1
	expect(await saved()).toEqual(["src/blocks.tsx", [config, blocks]]);
	await undo();
	// BLK-VED-2.2
	expect(await saved()).toEqual(first);

	await pick("blocks.tsx");
	await button("처음 열 파일").click();
	await button("파일 삭제").click();
	// BLK-VED-2.1
	expect(await saved()).toEqual([undefined, [config]]);
	await undo();
	// BLK-VED-2.2
	expect(await saved()).toEqual(["src/blocks.tsx", [config, blocks]]);
});

const BAR = ["chart bar", "x 월", "series 글 | 글 | chart-1", "data", "월 | 글", "1월 | 3", "2월 | 5"].join("\n");
const LINE = BAR.replace("chart bar", "chart line");
const FLOW = "flowchart LR\n  A[초안] --> B[발행]";

const of = (type: string) => `[data-monti-custom="${type}"]`;
const alerts = (type: string) => inEditor(`${of(type)} [role="alert"]`).map((each) => each.textContent);
const types = () => inEditor("figure").map((each) => each.dataset.type);
const areas = () => inEditor("textarea").length;
/** 본문 안의 그린 것 아래에 같은 폭으로 펼쳐진 관리자의 입력 칸인지. */
const opensBelow = (type: string) => {
	const [area, view] = [inBody(`${of(type)} textarea`), inBody(`${of(type)} .monti-block-sourced-view`)].map((each) =>
		each.getBoundingClientRect(),
	);
	return [
		area?.width === view?.width,
		(area?.top ?? 0) >= (view?.bottom ?? Infinity),
		inBody(`${of(type)} textarea`).dataset.slot,
	];
};
const formula = () => inEditor("annotation").map((each) => each.textContent);
const drawn = () => inEditor(`${of("mermaid")} .monti-block-mermaid > svg`).map((each) => each.textContent);
/** 커서가 놓이는 앞 문단 뒤에 블록을 둔 글. */
const after = (...blocks: Block[]) => [paragraph(text("앞 문단")), ...blocks];
const sourcesIn = (blocks: Block[]) => blocks.slice(1).map(({ attrs }) => attrs?.source);

test("BLK-VED-3 `ChartEditor`가 본문 폭 인라인 편집과 실시간 미리보기·오류 안내·접기·1회 되돌리기를 처리한다", async () => {
	const { save } = await openPost(after(block("chart", { source: BAR })));
	// BLK-VED-3.1
	await expect.poll(() => [types(), areas()]).toEqual([["bar"], 0]);
	await userEvent.click(inBody(`${of("chart")} .monti-block-chart-plot`), { position: { x: 100, y: 100 } });
	// BLK-VED-3.1
	await expect.poll(() => document.activeElement).toBe(field("차트 소스").element());
	// BLK-VED-3.1
	expect(opensBelow("chart")).toEqual([true, true, "textarea"]);
	const wrong = BAR.replace("x 월", "y 월");
	await field("차트 소스").fill(wrong);
	// BLK-VED-3.1
	await expect.poll(() => alerts("chart").map((each) => each?.startsWith("2줄: "))).toEqual([true]);
	await field("차트 소스").fill(LINE);
	// BLK-VED-3.1
	await expect.poll(() => [alerts("chart"), types()]).toEqual([[], ["line"]]);
	// BLK-VED-3.2
	expect(sourcesIn(await save())).toEqual([LINE]);
	await button("접기").click();
	// BLK-VED-3.1
	await expect.poll(() => [areas(), types()]).toEqual([0, ["line"]]);
	await undo();
	// BLK-VED-3.2
	expect(sourcesIn(await save())).toEqual([wrong]);
});

test("BLK-VED-4 `MathEditor`와 `MermaidEditor`가 인라인 실시간 미리보기·오류 중 직전 SVG 유지·1회 되돌리기를 처리한다", async () => {
	const { save } = await openPost(after(block("math", { source: "E = mc^2" }), block("mermaid", { source: FLOW })));
	const sources = async () => sourcesIn(await save());
	// BLK-VED-4.1
	await expect.poll(() => [formula(), areas()]).toEqual([["E = mc^2"], 0]);
	await userEvent.click(inBody(`${of("math")} .katex`));
	// BLK-VED-4.1
	await expect.poll(() => field("수식 소스").query()).not.toBeNull();
	// BLK-VED-4.1
	expect(opensBelow("math")).toEqual([true, true, "textarea"]);
	await field("수식 소스").fill("a^2 + b^2");
	// BLK-VED-4.1
	await expect.poll(formula).toEqual(["a^2 + b^2"]);
	// BLK-VED-4.2
	expect(await sources()).toEqual(["a^2 + b^2", FLOW]);
	await undo();
	// BLK-VED-4.2
	expect(await sources()).toEqual(["E = mc^2", FLOW]);
	await field("수식 소스").fill("\\frac{1}{");
	// BLK-VED-4.1
	await expect.poll(() => alerts("math").length).toBe(1);
	await undo();
	await button("접기").click();

	// BLK-VED-4.1
	await expect.poll(() => drawn()[0]?.includes("초안")).toBe(true);
	await userEvent.hover(inBody(of("mermaid")));
	await userEvent.click(inBody(`${of("mermaid")} [data-source-toggle]`));
	// BLK-VED-4.1
	await expect.poll(() => field("다이어그램 소스").query()).not.toBeNull();
	// BLK-VED-4.1
	expect(opensBelow("mermaid")).toEqual([true, true, "textarea"]);
	await field("다이어그램 소스").fill("flowchart ???");
	// BLK-VED-4.1
	await expect.poll(() => [alerts("mermaid").length, drawn()[0]?.includes("초안")]).toEqual([1, true]);
	const next = "flowchart LR\n  C[검토] --> D[완료]";
	await field("다이어그램 소스").fill(next);
	// BLK-VED-4.1
	await expect.poll(() => [alerts("mermaid").length, drawn()[0]?.includes("검토")]).toEqual([0, true]);
	// BLK-VED-4.2
	expect(await sources()).toEqual(["E = mc^2", next]);
	await undo();
	// BLK-VED-4.2
	expect(await sources()).toEqual(["E = mc^2", "flowchart ???"]);
});

test("BLK-VED-5 발행본 보기에서는 비주얼 블록 4종의 쓰기 컨트롤이 모두 숨겨지고 탐색기 거절 파일이 프레임 아래에 유지된다", async () => {
	const published = [
		explorer(CONFIG, BLOCKS, ...REJECTED),
		block("chart", { source: BAR }),
		block("math", { source: "E = mc^2" }),
		block("mermaid", { source: FLOW }),
	];
	await openPost([paragraph(text("초안"))], published);
	await openPublished();
	// BLK-VED-5.2
	await expect.poll(shown).toEqual(["config", "dup", "bad"]);
	// BLK-VED-5.1
	expect(["./src//config.ts", "../bad.ts"].map((each) => button(each).query())).toEqual([null, null]);
	// BLK-VED-5.1
	expect(
		[field("파일 경로"), ...["파일 추가", "처음 열 파일", "파일 삭제"].map(button)].map((each) => each.query()),
	).toEqual([null, null, null, null]);
	await pick("blocks.tsx");
	// BLK-VED-5.2
	await expect.poll(shown).toEqual(["blocks", "dup", "bad"]);
	/** 트리에 넣지 못한 코드가 탐색기 아래에 탐색기와 같은 폭으로 차례로 놓였는지. */
	const isBelow = () => {
		const [open, dup, bad] = codes().map((each) => (each.closest("[data-monti-code]") ?? each).getBoundingClientRect());
		const [bar, tree] = [".monti-block-explorer-bar", "[role=tree]"].map((each) =>
			inBody(each).getBoundingClientRect(),
		);
		if (!open || !dup || !bad || !bar || !tree) return false;
		const isFullWidth = [dup, bad].every(({ left, right }) => left < bar.left + 2 && right > bar.right - 2);
		return isFullWidth && dup.top > Math.max(open.bottom, tree.bottom) && bad.top > dup.bottom;
	};
	// BLK-VED-5.2
	await expect.poll(isBelow).toBe(true);
	await button("파일 트리 접기").click();
	// BLK-VED-5.2
	await expect.poll(() => isShown("[role=tree]")).toBe(false);
	// BLK-VED-5.2
	expect([shown(), isBelow()]).toEqual([["blocks", "dup", "bad"], true]);
	// BLK-VED-5.1
	await expect.poll(() => [types(), formula(), drawn()[0]?.includes("초안")]).toEqual([["bar"], ["E = mc^2"], true]);
	// BLK-VED-5.1
	expect([areas(), inEditor("[data-source-toggle]").length]).toEqual([0, 0]);
});
