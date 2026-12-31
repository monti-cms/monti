import * as admin from "@monti-cms/blocks/admin";
import { expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { codeAs, effect, holding, paragraph, text } from "../__test__/docs";
import { button, composingEnter, openPost, openPublished, SITE, selectText, typeOver } from "./__test__/admin";
import { allowClipboard, pasted, styleOf } from "./__test__/blog";
import {
	allIn,
	checkbox,
	colored,
	field,
	frameOf,
	headOf,
	lowestContrasts,
	numberAt,
	numbersOf,
	oneIn,
	shownCode,
	tool,
	toolNames,
	undo,
	useTool,
} from "./__test__/code-editor";

// 공개 `<MontiAdmin />`에 연결한 코드 블록 편집기: 상자 · 도구 행 · 표기가 남은 블록 · 발행본.

/** 주석 · 예약어 · 글자 · 수 · 함수의 색이 모두 있는 줄. */
const LINE = 'const a = run("b", 1, null); // 주석';
const SLOW = { timeout: 10_000 };

/** 보이는 줄마다의 위쪽 자리와 높이. */
const boxes = (id: string, selector: string) =>
	allIn(id, selector).map((each) => {
		const { top, height } = each.getBoundingClientRect();
		return [top, height];
	});

/** 보이는 코드 줄마다의 위쪽 자리. 글자 상자는 24px 줄의 가운데에 선다. */
function lineCenters(id: string): number[] {
	const root = allIn(id, "[data-node-view-content] code, code[data-node-view-content], pre code")[0] as HTMLElement;
	const { top } = root.getBoundingClientRect();
	const rows = Math.round(root.getBoundingClientRect().height / 24);
	return Array.from({ length: rows }, (_, row) => top + row * 24);
}

test("BLK-CED-1 관리자 진입점이 코드 블록 편집기·설정 팩토리·코드 전용 마크 설정을 내보내고 초안에 24px 정렬과 실시간 Shiki 문법 색을 그린다", async () => {
	const { codeEditor, createCodeEditor, editorMarks } = admin;
	// BLK-CED-1.1
	expect([
		typeof codeEditor.Editor,
		typeof createCodeEditor({}).Editor,
		editorMarks.codeTip.scope,
		editorMarks.codeFold.scope,
	]).toEqual(["function", "function", "code", "code"]);

	const long = `const long = "${"x".repeat(200)}";`;
	const source = ["run();", long, "", "function run() {", "  return 1;", "}", "end();"].join("\n");
	const folded = (id: string) => codeAs(id, { lines: [effect("collapse", 3, 6)] }, text(source));
	const tones = ["highlight", "plus", "minus", "warning", "error"].map((name, line) => effect(name, line, line + 1));
	const all = text([...tones, LINE, LINE].map(() => LINE).join("\n"));
	const contrasted = [
		codeAs("focused", { lines: [effect("focus", 0, 1)] }, text(`${LINE}\n${LINE}`)),
		codeAs("tones", { lines: tones, lineNumbers: true }, all),
	];
	const draft = [folded("top"), holding("callout", { tone: "note" }, folded("nested")), ...contrasted];
	await openPost(draft, contrasted, SITE);
	for (const id of ["top", "nested"]) {
		// BLK-CED-1.2
		await expect.poll(() => [headOf(id), colored(id).includes("function")], SLOW).toEqual(["TypeScript", true]);
		const rows = boxes(id, '[data-slot="code-number"]');
		const scroll = allIn(id, '[data-slot="code-editor-scroll"]')[0] as HTMLElement;
		// BLK-CED-1.2
		expect([numbersOf(id).map(([line]) => line), scroll.scrollWidth > scroll.clientWidth]).toEqual([
			[1, 2, 3, 4, 7],
			true,
		]);
		// BLK-CED-1.2
		expect(rows.map(([top], row) => [(top ?? 0) - (rows[0]?.[0] ?? 0) - row * 24, rows[row]?.[1]])).toEqual(
			rows.map(() => [0, 24]),
		);
		// BLK-CED-1.2
		expect([boxes(id, '[data-slot="code-ground"]'), lineCenters(id)]).toEqual([rows, rows.map(([top]) => top)]);
	}

	const least = async (picks: boolean) => {
		await vi.waitUntil(() => colored("tones").includes("const") && colored("focused").includes("const"), SLOW);
		if (picks) await numberAt("tones", 7).click();
		if (picks) await vi.waitUntil(() => allIn("tones", '[data-slot="code-ground"][data-tone=picked]').length === 1);
		const seen = [];
		for (const isDark of [false, true]) {
			document.documentElement.classList.toggle("dark", isDark);
			await vi.waitUntil(() => document.getAnimations().length === 0);
			seen.push({ ...lowestContrasts("focused"), ...lowestContrasts("tones") });
		}
		document.documentElement.classList.remove("dark");
		if (picks) await userEvent.keyboard("{Escape}");
		return seen.map((each) => Object.entries(each).map(([tone, ratio]) => [tone, ratio >= 4.5 || ratio]));
	};
	const passing = ["focus", "dim", "neutral", "plus", "minus", "warning", "error", "default"].map((tone) => [
		tone,
		true,
	]);
	const picked = [...passing, ["picked", true]];
	// BLK-CED-1.2
	expect(await least(true)).toEqual([picked, picked]);
	await openPublished();
	// BLK-CED-1.2
	expect(await least(false)).toEqual([passing, passing]);
});

test("BLK-CED-2 검색 가능 언어 선택기로 사이트 언어를 골라 저장하고 목록 밖 언어도 안전하게 표시한다", async () => {
	const site = { ...SITE, codeEditor: admin.createCodeEditor({ languages: ["ts", "python", "rust"] }) };
	const { save } = await openPost(
		[
			codeAs("b1", { language: undefined }, text("def run(): pass")),
			codeAs("b2", { language: "zig-custom" }, text("const a = 1;")),
		],
		undefined,
		site,
	);
	const search = page.getByRole("combobox", { name: "언어 찾기" });
	const options = () => page.getByRole("option").elements();
	await useTool("b1", "언어");
	await expect.element(search).toHaveFocus();
	await userEvent.keyboard("python");
	await userEvent.keyboard("{Enter}");
	// BLK-CED-2.1
	await expect.poll(() => [headOf("b1"), colored("b1").includes("def")], SLOW).toEqual(["Python", true]);
	const [first] = await save();
	// BLK-CED-2.1
	expect(first?.attrs?.language).toBe("python");

	const language = await tool("b2", "언어");
	await language.click();
	await expect.element(search).toHaveFocus();
	const current = options().find((each) => each.textContent?.includes("지금 언어"));
	// BLK-CED-2.2
	expect([headOf("b2"), current?.textContent]).toEqual(["zig-custom", "zig-custom 지금 언어zig-custom"]);
	await userEvent.keyboard("{Escape}");
	// BLK-CED-2.2
	await expect.poll(() => [options().length, document.activeElement === language.element()]).toEqual([0, true]);
});

test("BLK-CED-3 도구 행의 파일 이름 카드가 IME 조합을 지키며 파일 이름을 저장한다", async () => {
	const { save, saved } = await openPost([codeAs("b1", {}, text("run();"))], undefined, SITE);
	await useTool("b1", "파일 이름");
	const name = field("파일 이름");
	await name.fill("한");
	composingEnter(name.element());
	// BLK-CED-3.1
	expect([name.query() !== null, headOf("b1"), saved]).toEqual([true, "TypeScript", []]);
	await typeOver(name, "src/app.ts");
	await userEvent.keyboard("{Enter}");
	// BLK-CED-3.1
	await expect.poll(() => [name.query(), headOf("b1")]).toEqual([null, "src/app.ts\nTypeScript"]);
	const [block] = await save();
	// BLK-CED-3.1
	expect(block?.attrs).toEqual({ language: "ts", title: "src/app.ts" });
	// 헤더의 파일 이름을 직접 클릭해 바로 수정하고, Ctrl/Meta+A 뒤 Escape 취소 및 초점 복귀와 언어 선택기를 확인한다.
	await page.getByRole("button", { name: "src/app.ts" }).click();
	const inline = page.getByRole("textbox", { name: "파일 이름 수정" });
	await typeOver(inline, "src/main.ts");
	await userEvent.keyboard("{Enter}");
	// BLK-CED-3.1
	await expect
		.poll(() => [headOf("b1"), document.activeElement?.textContent])
		.toEqual(["src/main.ts\nTypeScript", "src/main.ts"]);
	await page.getByRole("button", { name: "src/main.ts" }).click();
	const retry = page.getByRole("textbox", { name: "파일 이름 수정" });
	await typeOver(retry, "src/aborted.ts");
	retry.element().dispatchEvent(new KeyboardEvent("keydown", { key: "a", metaKey: true, bubbles: true }));
	await userEvent.keyboard("{Escape}");
	// BLK-CED-3.1
	await expect
		.poll(() => [headOf("b1"), document.activeElement?.textContent])
		.toEqual(["src/main.ts\nTypeScript", "src/main.ts"]);
	await page.getByRole("button", { name: "TypeScript" }).click();
	// BLK-CED-3.1
	await expect.element(page.getByRole("combobox", { name: "언어 찾기" })).toHaveFocus();
	await userEvent.keyboard("{Escape}");
});

const digits = (id: string) =>
	allIn(id, '[data-slot="code-number-digits"]').map(
		(each) => each.checkVisibility({ visibilityProperty: true }) && each.textContent,
	);

test("BLK-CED-4 도구 행의 줄 번호 토글이 화면과 저장 문서에 반영된다", async () => {
	const { save } = await openPost([codeAs("b1", {}, text("run();\nend();"))], undefined, SITE);
	await vi.waitUntil(() => digits("b1").join() === "false,false");
	await useTool("b1", "줄 번호");
	// BLK-CED-4.1
	await expect.poll(() => digits("b1")).toEqual(["1", "2"]);
	const [block] = await save();
	// BLK-CED-4.1
	expect(block?.attrs).toEqual({ language: "ts", lineNumbers: true });
});

test("BLK-CED-5 도구 행의 복사 버튼이 UI 기호가 빠진 순수 코드만 클립보드에 복사한다", async () => {
	const content = [text("run("), text("a, b", { type: "codeFold" }), text(").then", { type: "codeTip", text: "뒤" })];
	await openPost([codeAs("b1", {}, ...content)], undefined, SITE);
	await allowClipboard();
	await useTool("b1", "복사");
	await expect.element(await tool("b1", "복사했어요")).toBeVisible();
	// BLK-CED-5.1
	expect(await pasted()).toBe("run(a, b).then");
});

test("BLK-CED-6 코드 탐색기 직계 자식 코드 블록만 중복 파일명과 이중 테두리를 숨기고 다른 컨테이너 안에서는 파일명 컨트롤을 유지한다", async () => {
	await openPost(
		[
			holding("codeExplorer", undefined, codeAs("run", { title: "src/run.ts" }, text("run();"))),
			holding("callout", { tone: "note" }, codeAs("note", { title: "src/note.ts" }, text("note();"))),
		],
		undefined,
		SITE,
	);
	await vi.waitUntil(() => headOf("run") === "TypeScript");
	const bar = (await tool("run", "언어")).element().closest('[role="toolbar"]') as HTMLElement;
	const { left, top, width } = bar.getBoundingClientRect();
	const atCorners = [left + 8, left + width - 8].map((x) => bar.contains(document.elementFromPoint(x, top + 8)));
	// BLK-CED-6.1
	expect([
		toolNames("run").includes("파일 이름"),
		styleOf(frameOf("run"), "border-top-width", "border-left-width", "border-top-left-radius"),
		atCorners,
	]).toEqual([false, ["0px", "0px", "0px"], [true, true]]);
	await expect.element(await tool("note", "파일 이름")).toBeVisible();
	// BLK-CED-6.2
	expect([headOf("note"), styleOf(frameOf("note"), "border-top-width")]).toEqual(["src/note.ts\nTypeScript", ["1px"]]);
});

const RAW = "// [!code ++]\nconst a = 1;";
const RAW_ATTRS = { language: "ts", meta: "lnum" };

test("BLK-CED-7 원시 펜스 주석이 든 코드 블록은 열기만 하면 원문을 보존하고 첫 구조화 편집 시 단일 이력으로 전환하며 1회 되돌리기로 복구한다", async () => {
	const raw = (id: string) => codeAs(id, { meta: "lnum" }, text(RAW));
	const { save } = await openPost([raw("b1"), raw("b2"), paragraph(text("글"))], undefined, SITE);
	const codeIn = async () => (await save()).slice(0, 2).map(({ attrs, content }) => [attrs, content]);
	const before = [RAW_ATTRS, [text(RAW)]];
	await vi.waitUntil(() => colored("b1").length > 0, SLOW);
	selectText("글");
	await userEvent.keyboard("다른 글");
	// BLK-CED-7.1
	expect(await codeIn()).toEqual([before, before]);
	await allowClipboard();
	await useTool("b1", "복사");
	await expect.element(await tool("b1", "복사했어요")).toBeVisible();
	// BLK-CED-7.1
	expect(await pasted()).toBe("const a = 1;");

	await numberAt("b1", 2).click();
	await checkbox("경고").click();
	const clean = [text("const a = 1;")];
	const lines = [effect("plus", 0, 1), effect("warning", 0, 1)];
	// BLK-CED-7.2
	expect(await codeIn()).toEqual([[{ language: "ts", lineNumbers: true, lines }, clean], before]);
	await userEvent.keyboard("{Escape}");
	await undo();
	// BLK-CED-7.2
	expect(await codeIn()).toEqual([before, before]);

	await useTool("b2", "줄 번호");
	// BLK-CED-7.3
	expect(await codeIn()).toEqual([before, [{ language: "ts", lines: [effect("plus", 0, 1)] }, clean]]);
});

test("BLK-CED-8 발행본 보기에서는 쓰기 컨트롤 없이 구조화 블록과 원시 펜스 블록의 문법 색·줄 효과·접기·글자 효과 확인과 복사만 동작한다", async () => {
	const lines = [effect("highlight", 0, 1), effect("collapse", 1, 4)];
	const published = [
		codeAs(
			"b1",
			{ title: "src/run.ts", lineNumbers: true, lines },
			text("run("),
			text("a, b", { type: "codeFold" }),
			text(")"),
			text(".then", { type: "codeTip", text: "끝나면 부른다" }),
			text(";\nif (a) {\n  b();\n}\nend();"),
		),
		codeAs("b2", { meta: "lnum" }, text("// [!code ++]\nconst raw = 1;")),
		codeAs(
			"b3",
			{ rules: [{ scope: "document", name: "codeFold", pattern: "className", flags: "" }] },
			text("const", { type: "color", background: "yellow" }),
			text(" "),
			text("a = className", { type: "color", color: "red" }),
			text(";\n"),
			text("const", { type: "tooltip", text: "상수" }),
			text(" b = 1;\nconst c = 2;"),
		),
	];
	const { color, tooltip } = admin.editorMarks;
	const site = {
		...SITE,
		editorMarks: {
			...admin.editorMarks,
			color: { ...color, scope: "both" as const },
			tooltip: { ...tooltip, scope: "both" as const },
		},
	};
	await openPost([codeAs("b1", {}, text("초안"))], published, site);
	await openPublished();
	// BLK-CED-8.1
	await expect.poll(() => [colored("b1").includes("if"), colored("b2").includes("const")], SLOW).toEqual([true, true]);
	await numberAt("b1", 1).click({ button: "right" });
	await page.elementLocator(frameOf("b1")).hover();
	// BLK-CED-8.1
	expect([
		document.querySelectorAll('[role="toolbar"][aria-label="코드 블록"], [role="dialog"]').length,
		headOf("b1"),
	]).toEqual([0, "src/run.ts\nTypeScript"]);
	// BLK-CED-8.1
	expect([numbersOf("b1"), digits("b1"), numbersOf("b2"), digits("b2"), shownCode("b2")]).toEqual([
		[
			[1, "neutral"],
			[2, undefined],
			[5, undefined],
		],
		["1", "2", "5"],
		[[1, "plus"]],
		["1"],
		"const raw = 1;",
	]);

	await button("접힌 2줄").click();
	// BLK-CED-8.2
	await expect.poll(() => numbersOf("b1").map(([line]) => line)).toEqual([1, 2, 3, 4, 5]);
	const reds = () => allIn("b3", "pre .monti-block-color[data-color=red]").map((each) => each.textContent);
	// BLK-CED-8.2
	expect([reds().join(""), shownCode("b3")]).toEqual(["a = ", "const a = …;\nconst b = 1;\nconst c = 2;"]);
	await oneIn("b3", '[aria-label="접은 글자 펼치기"]').click();
	// BLK-CED-8.2
	await expect
		.poll(() => [reds().join(""), shownCode("b3")])
		.toEqual(["a = className", "const a = className‹;\nconst b = 1;\nconst c = 2;"]);
	const [redWrap] = allIn("b3", "pre .monti-block-color[data-color=red]");
	const expandedToken = allIn("b3", "pre .monti-block-color[data-color=red] [data-token]").find(
		(each) => each.textContent === "className",
	);
	const plainConst = allIn("b3", "pre [data-token]").find(
		(each) => each.textContent === "const" && !each.closest(".monti-block-color, .monti-block-tooltip"),
	);
	const [bgConst] = allIn("b3", "pre .monti-block-color[data-background=yellow] [data-token]");
	const [tipConst] = allIn("b3", "pre .monti-block-tooltip [data-token]");
	// BLK-CED-8.2
	expect([
		expandedToken ? getComputedStyle(expandedToken).color : "",
		bgConst ? getComputedStyle(bgConst).color : "",
		tipConst ? getComputedStyle(tipConst).color : "",
	]).toEqual([
		getComputedStyle(redWrap).color,
		plainConst ? getComputedStyle(plainConst).color : "",
		plainConst ? getComputedStyle(plainConst).color : "",
	]);
	await oneIn("b1", '[aria-label="접은 글자 펼치기"]').click();
	// BLK-CED-8.2
	await expect.poll(() => shownCode("b1")?.startsWith("run(a, b")).toBe(true);
	await oneIn("b1", "[aria-describedby]").hover();
	// BLK-CED-8.2
	await expect.element(page.getByRole("tooltip")).toHaveTextContent("끝나면 부른다");
	await allowClipboard();
	const copies = [];
	for (const id of ["b1", "b2"]) {
		await oneIn(id, '[data-slot="code-block-copy-button"]').click();
		await vi.waitUntil(() => allIn(id, "[data-copied]").length === 1);
		copies.push(await pasted());
	}
	// BLK-CED-8.2
	expect(copies).toEqual(["run(a, b).then;\nif (a) {\n  b();\n}\nend();", "const raw = 1;"]);
});
