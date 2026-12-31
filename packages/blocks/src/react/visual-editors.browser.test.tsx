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

test("BLK-VIS-7 `<MontiAdmin />`의 `CodeExplorerEditor`가 빈 파일·거절 경로 편집·트리 접기·파일 추가·경로 수정·기본 파일 지정·삭제와 단계별 되돌리기·읽기 전용을 처리한다", async () => {
	const files = () =>
		holding(
			"codeExplorer",
			{ open: "src/config.ts" },
			code("config", "src/config.ts"),
			code("blocks", "src/blocks.tsx"),
			code("dup", "./src//config.ts"),
			code("bad", "../bad.ts"),
		);
	const { save } = await openPost([files()], [files()]);
	const saved = async () => explorerIn(await save());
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

	// BLK-VIS-7.1
	await expect.poll(shown).toEqual(["config"]);
	await pick("blocks.tsx");
	// BLK-VIS-7.1
	await expect.poll(shown).toEqual(["blocks"]);
	await userEvent.keyboard("쓴 ");
	// BLK-VIS-7.1
	await expect.poll(shown).toEqual(["쓴 blocks"]);
	await userEvent.click(inBody('[aria-label="src"] > [data-row]'));
	await userEvent.keyboard("{ArrowRight}{ArrowRight}");
	// BLK-VIS-7.1
	await expect.poll(() => document.activeElement?.ariaLabel).toBe("config.ts");
	await button("파일 트리 접기").click();
	// BLK-VIS-7.1
	await expect.poll(() => isShown("[role=tree]")).toBe(false);
	await button("파일 트리 펼치기").click();
	// BLK-VIS-7.1
	await expect.poll(() => isShown("[role=tree]")).toBe(true);

	const [config, written] = [
		["src/config.ts", "config"],
		["src/blocks.tsx", "쓴 blocks"],
	];
	await button("../bad.ts").click();
	// BLK-VIS-7.1
	await expect.poll(() => [path(), shown(), isStarOff()]).toEqual(["../bad.ts", ["bad"], true]);
	await button("./src//config.ts").click();
	// BLK-VIS-7.1
	await expect.poll(() => [path(), shown(), isStarOff()]).toEqual(["./src//config.ts", ["dup"], true]);
	await rename("src/dup.ts");
	// BLK-VIS-7.1
	expect(await saved()).toEqual(["src/config.ts", [config, written, ["src/dup.ts", "dup"], ["../bad.ts", "bad"]]]);
	await rename("./src//config.ts");
	// BLK-VIS-7.1
	await expect.poll(isStarOff).toBe(true);
	await button("파일 삭제").click();
	// BLK-VIS-7.1
	expect(await saved()).toEqual(["src/config.ts", [config, written, ["../bad.ts", "bad"]]]);
	await button("../bad.ts").click();
	await rename("src/fixed.ts");
	const fixed = ["src/fixed.ts", "bad"];
	// BLK-VIS-7.1
	expect(await saved()).toEqual(["src/config.ts", [config, written, fixed]]);

	await pick("config.ts");
	// BLK-VIS-7.2
	await expect.poll(path).toBe("src/config.ts");
	await rename("src/site.ts");
	// BLK-VIS-7.2
	expect(await saved()).toEqual(["src/site.ts", [["src/site.ts", "config"], written, fixed]]);
	await undo();
	// BLK-VIS-7.2
	expect(await saved()).toEqual(["src/config.ts", [config, written, fixed]]);

	await button("파일 추가").click();
	// BLK-VIS-7.2
	expect(await saved()).toEqual(["src/config.ts", [config, written, fixed, ["file-4.ts", ""]]]);
	await undo();
	// BLK-VIS-7.2
	expect(await saved()).toEqual(["src/config.ts", [config, written, fixed]]);
	await button("파일 추가").click();
	// BLK-VIS-7.1
	await expect.poll(() => [path(), shown()]).toEqual(["file-4.ts", [""]]);
	await userEvent.keyboard("새");
	const added = ["file-4.ts", "새"];
	// BLK-VIS-7.1
	expect(await saved()).toEqual(["src/config.ts", [config, written, fixed, added]]);

	await pick("blocks.tsx");
	// BLK-VIS-7.2
	await expect.poll(path).toBe("src/blocks.tsx");
	await button("처음 열 파일").click();
	// BLK-VIS-7.2
	expect(await saved()).toEqual(["src/blocks.tsx", [config, written, fixed, added]]);
	await undo();
	// BLK-VIS-7.2
	expect(await saved()).toEqual(["src/config.ts", [config, written, fixed, added]]);
	await pick("blocks.tsx");
	await button("처음 열 파일").click();
	await button("파일 삭제").click();
	// BLK-VIS-7.2
	expect(await saved()).toEqual([undefined, [config, fixed, added]]);
	await undo();
	// BLK-VIS-7.2
	expect(await saved()).toEqual(["src/blocks.tsx", [config, written, fixed, added]]);

	await openPublished();
	// BLK-VIS-7.3
	await expect.poll(shown).toEqual(["config", "dup", "bad"]);
	// BLK-VIS-7.3
	expect(["./src//config.ts", "../bad.ts"].map((each) => button(each).query())).toEqual([null, null]);
	// BLK-VIS-7.3
	expect(
		[field("파일 경로"), ...["파일 추가", "처음 열 파일", "파일 삭제"].map(button)].map((each) => each.query()),
	).toEqual([null, null, null, null]);
	await pick("blocks.tsx");
	// BLK-VIS-7.3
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
	// BLK-VIS-7.3
	await expect.poll(isBelow).toBe(true);
	await button("파일 트리 접기").click();
	// BLK-VIS-7.3
	await expect.poll(() => isShown("[role=tree]")).toBe(false);
	// BLK-VIS-7.3
	expect([shown(), isBelow()]).toEqual([["blocks", "dup", "bad"], true]);
});

const BAR = ["chart bar", "x 월", "series 글 | 글 | chart-1", "data", "월 | 글", "1월 | 3", "2월 | 5"].join("\n");
const LINE = BAR.replace("chart bar", "chart line");
const FLOW = "flowchart LR\n  A[초안] --> B[발행]";

test("BLK-VIS-8 `<MontiAdmin />`의 `ChartEditor`·`MathEditor`·`MermaidEditor`가 본문 폭 인라인 소스 편집과 실시간 미리보기·오류 안내·단계별 되돌리기·읽기 전용을 처리한다", async () => {
	const doc = () => [
		paragraph(text("앞 문단")),
		block("chart", { source: BAR }),
		block("math", { source: "E = mc^2" }),
		block("mermaid", { source: FLOW }),
	];
	const { save } = await openPost(doc(), doc());
	const sources = async () => (await save()).slice(1).map(({ attrs }) => attrs?.source);
	const of = (type: string) => `[data-monti-custom="${type}"]`;
	const alerts = (type: string) => inEditor(`${of(type)} [role="alert"]`).map((each) => each.textContent);
	const types = () => inEditor("figure").map((each) => each.dataset.type);
	const undo = () => button("되돌리기").click();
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

	// BLK-VIS-8.1
	await expect.poll(() => [types(), areas()]).toEqual([["bar"], 0]);
	await userEvent.click(inBody(`${of("chart")} .monti-block-chart-plot`), { position: { x: 100, y: 100 } });
	// BLK-VIS-8.1
	await expect.poll(() => document.activeElement).toBe(field("차트 소스").element());
	// BLK-VIS-8.1
	expect(opensBelow("chart")).toEqual([true, true, "textarea"]);
	const wrong = BAR.replace("x 월", "y 월");
	await field("차트 소스").fill(wrong);
	// BLK-VIS-8.1
	await expect.poll(() => alerts("chart").map((each) => each?.startsWith("2줄: "))).toEqual([true]);
	await field("차트 소스").fill(LINE);
	// BLK-VIS-8.1
	await expect.poll(() => [alerts("chart"), types()]).toEqual([[], ["line"]]);
	// BLK-VIS-8.2
	expect(await sources()).toEqual([LINE, "E = mc^2", FLOW]);
	await button("접기").click();
	// BLK-VIS-8.1
	await expect.poll(() => [areas(), types()]).toEqual([0, ["line"]]);
	await undo();
	// BLK-VIS-8.2
	expect(await sources()).toEqual([wrong, "E = mc^2", FLOW]);

	await userEvent.click(inBody(`${of("math")} .katex`));
	// BLK-VIS-8.1
	await expect.poll(() => field("수식 소스").query()).not.toBeNull();
	// BLK-VIS-8.1
	expect(opensBelow("math")).toEqual([true, true, "textarea"]);
	const formula = () => inEditor("annotation").map((each) => each.textContent);
	await field("수식 소스").fill("a^2 + b^2");
	// BLK-VIS-8.1
	await expect.poll(formula).toEqual(["a^2 + b^2"]);
	// BLK-VIS-8.2
	expect(await sources()).toEqual([wrong, "a^2 + b^2", FLOW]);
	await undo();
	// BLK-VIS-8.2
	expect(await sources()).toEqual([wrong, "E = mc^2", FLOW]);
	await field("수식 소스").fill("\\frac{1}{");
	// BLK-VIS-8.1
	await expect.poll(() => alerts("math").length).toBe(1);
	await undo();
	await button("접기").click();

	const drawn = () => inEditor(`${of("mermaid")} .monti-block-mermaid > svg`).map((each) => each.textContent);
	// BLK-VIS-8.1
	await expect.poll(() => drawn()[0]?.includes("초안")).toBe(true);
	await userEvent.hover(inBody(of("mermaid")));
	await userEvent.click(inBody(`${of("mermaid")} [data-source-toggle]`));
	// BLK-VIS-8.1
	await expect.poll(() => field("다이어그램 소스").query()).not.toBeNull();
	// BLK-VIS-8.1
	expect(opensBelow("mermaid")).toEqual([true, true, "textarea"]);
	await field("다이어그램 소스").fill("flowchart ???");
	// BLK-VIS-8.1
	await expect.poll(() => [alerts("mermaid").length, drawn()[0]?.includes("초안")]).toEqual([1, true]);
	const next = "flowchart LR\n  C[검토] --> D[완료]";
	await field("다이어그램 소스").fill(next);
	// BLK-VIS-8.1
	await expect.poll(() => [alerts("mermaid").length, drawn()[0]?.includes("검토")]).toEqual([0, true]);
	// BLK-VIS-8.2
	expect(await sources()).toEqual([wrong, "E = mc^2", next]);
	await undo();
	// BLK-VIS-8.2
	expect(await sources()).toEqual([wrong, "E = mc^2", "flowchart ???"]);

	await openPublished();
	// BLK-VIS-8.2
	await expect.poll(() => [types(), formula(), drawn()[0]?.includes("초안")]).toEqual([["bar"], ["E = mc^2"], true]);
	// BLK-VIS-8.2
	expect([areas(), inEditor("[data-source-toggle]").length]).toEqual([0, 0]);
});
