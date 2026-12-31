import type { Meta, StoryObj } from "@storybook/react-vite";
import { cloneElement, useState } from "react";
import { expect, screen, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import type { SiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { CODE_MARKS, codeProbe, copied, selectBlock, selectIn } from "./code-story.tsx";
import { bodyScene, clip, EditorHarness, editorOf, findBody, line, saveBody, text } from "./story-harness.tsx";

// 코드 블록 안의 마크와 붙여넣기(docs/acceptance/admin/pages/editor/custom-blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/CodeMarks",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const TIP = { type: "codeTip", text: "설명" };
const CODE: Block = {
	id: "c-1",
	type: "codeBlock",
	attrs: { language: "ts" },
	content: [
		text("const", [{ type: "bold" }]),
		text(" "),
		text("name", [TIP]),
		text(" = "),
		text("make()", [{ type: "codeFold", open: true }]),
		text(";"),
	],
};

const bar = () => screen.findByRole("toolbar", { name: "글자 서식" });
const labels = async () =>
	within(await bar())
		.getAllByRole("button")
		.map((button) => button.getAttribute("aria-label"));

const owned = codeProbe();
const ownedScene = bodyScene([CODE, line("p-1", "문단 글")], [], {
	site: { ...CODE_MARKS, codeEditor: owned.codeEditor },
});

export const CodeMarks: Story = {
	name: "ADM-CBL-25 코드 블록 안 허용 마크가 왕복·편집되고 문단과 코드의 서식 툴바·커서 카드 소유권이 분리된다",
	render: ownedScene.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await owned.find("c-1");
		selectIn(body, "p-1", 0, 2);
		const prose = await labels();
		// ADM-CBL-25.1
		expect(["tooltip", "codeTip", "codeFold"].filter((type) => prose.includes(type))).toEqual(["tooltip"]);
		selectIn(body, "c-1", 8);
		await waitFor(() => {
			if (!owned.views["c-1"]?.activeMarks.codeTip) throw new Error("커서가 아직 codeTip에 있지 않다");
		});
		// ADM-CBL-25.1
		expect(screen.queryAllByRole("toolbar").map((each) => each.getAttribute("aria-label"))).not.toContain("codeTip");
		selectIn(body, "c-1", 11, 13);
		// ADM-CBL-25.1
		expect(await labels()).toEqual(["굵게", "기울임", "밑줄", "취소선", "서식 지우기"]);

		const mark = (from: number, to: number, ...edit: Parameters<(typeof owned.views)[string]["setCodeMark"]>) => {
			selectIn(body, "c-1", from, to);
			return owned.views["c-1"]?.setCodeMark(...edit);
		};
		// ADM-CBL-25.2
		expect([
			mark(0, 5, "bold", null),
			mark(11, 12, "bold"),
			mark(8, 8, "codeTip", { text: "새 설명" }),
			mark(13, 17, "codeFold", null),
			mark(19, 20, "codeFold", {}),
			mark(0, 5, "codeTip", { text: "상수" }),
		]).toEqual([true, true, true, true, true, true]);
		const [saved] = await saveBody(canvasElement, ownedScene);
		// ADM-CBL-25.2
		expect(saved?.content).toEqual([
			text("const", [{ type: "codeTip", text: "상수" }]),
			text(" "),
			text("name", [{ type: "codeTip", text: "새 설명" }]),
			text(" "),
			text("=", [{ type: "bold" }]),
			text(" make"),
			text("()", [{ type: "codeFold", open: true }]),
			text(";", [{ type: "codeFold" }]),
		]);

		const before = editorOf(body).getJSON();
		const refused = [
			mark(0, 5, "tooltip", { text: "설명" }),
			mark(0, 5, "link", { href: "https://example.com" }),
			mark(0, 5, "codeTip", { text: "" }),
			mark(5, 5, "codeFold", {}),
		];
		selectIn(body, "p-1", 0, 2);
		// ADM-CBL-25.3
		expect([...refused, owned.views["c-1"]?.setCodeMark("bold")]).toEqual([false, false, false, false, false]);
		// ADM-CBL-25.3
		expect(editorOf(body).getJSON()).toEqual(before);
	},
};

const LINKS: Block = {
	id: "p-1",
	type: "paragraph",
	content: [
		text("도움말", [{ type: "tooltip", text: "설명" }]),
		text("링크", [{ type: "link", href: "https://example.com" }]),
		text("원형", [{ type: "link", href: "https://example.com", extra: "keep" }]),
	],
};
const RICH: Block = {
	...CODE,
	attrs: {
		language: "ts",
		title: "app.ts",
		lineNumbers: { from: 3 },
		lines: { "1": ["focus"] },
		rules: [{ find: "make", effect: "bold" }],
	},
};
const pasting = codeProbe();
const pastingSite: SiteBlocks = { ...CODE_MARKS, codeEditor: pasting.codeEditor };
const pastingScene = bodyScene(
	[LINKS, RICH, line("p-2", "글"), line("c-2", "코드", "codeBlock"), line("p-3", "끝")],
	[],
	{
		site: pastingSite,
	},
);
let openScope: () => void = () => {};

/** 등록한 `tooltip`의 `scope`를 `"both"`로 바꿀 수 있는 화면. */
function ScopedScene() {
	const [scene] = useState(pastingScene.render);
	const [site, setSite] = useState(pastingSite);
	openScope = () => setSite({ ...pastingSite, editorMarks: { ...CODE_MARKS.editorMarks, tooltip: { scope: "both" } } });
	return cloneElement(scene, { value: site });
}

export const CodePaste: Story = {
	name: "ADM-CBL-26 코드와 문단 사이의 붙여넣기가 마크 범위를 격리하고 전체 코드 블록 붙여넣기와 마크 범위 변경 시 초안을 보존한다",
	render: () => <ScopedScene />,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await pasting.find("c-1");
		selectIn(body, "c-1", 6, 20);
		const code = copied(body);
		selectIn(body, "p-2", 1);
		clip(body, "paste", code);
		selectIn(body, "p-1", 0, 7);
		const prose = copied(body);
		selectIn(body, "c-2", 2);
		clip(body, "paste", prose);
		// 글 없이 HTML만 온 붙여넣기도 같은 규칙을 따른다.
		const htmlOnly = new DataTransfer();
		htmlOnly.setData("text/html", prose.getData("text/html"));
		clip(body, "paste", htmlOnly);
		selectBlock(body, "c-1");
		const whole = copied(body);
		selectIn(body, "p-3", 1);
		clip(body, "paste", whole);
		const saved = await saveBody(canvasElement, pastingScene);
		const contentOf = (id: string) => saved.find((block) => block.id === id)?.content;
		// ADM-CBL-26.1
		expect(contentOf("p-2")).toEqual([text("글name = make();")]);
		// ADM-CBL-26.1
		expect(contentOf("c-2")).toEqual([text("코드도움말링크원형도움말링크원형")]);
		const pasted = saved.find(({ id, type }) => type === "codeBlock" && id !== "c-1" && id !== "c-2");
		// ADM-CBL-26.2
		expect({ ...pasted, id: "c-1" }).toEqual(RICH);

		selectIn(body, "p-2", 0);
		editorOf(body).commands.insertContent("새 ");
		const draft = editorOf(body).getJSON();
		openScope();
		await waitFor(() => {
			if (!pasting.views["c-1"]?.allowedCodeMarks.includes("tooltip")) throw new Error("새 범위로 아직 열리지 않았다");
		});
		const reopened = await findBody(canvasElement);
		// ADM-CBL-26.3
		expect(editorOf(reopened).getJSON()).toEqual(draft);
		selectIn(reopened, "p-2", 0, 2);
		// ADM-CBL-26.3
		expect(await labels()).toContain("tooltip");
		selectIn(reopened, "c-2", 0, 2);
		// ADM-CBL-26.3
		expect(pasting.views["c-2"]?.setCodeMark("tooltip", { text: "코드 설명" })).toBe(true);
	},
};

const inner = codeProbe();
const innerScene = bodyScene([CODE, line("c-2", "코드", "codeBlock")], [], {
	site: { ...CODE_MARKS, codeEditor: inner.codeEditor },
});

export const RegressionCodeToCode: Story = {
	name: "회귀: 코드에서 복사한 글자를 다른 코드 블록에 붙이면 코드에 걸 수 있는 마크가 남는다",
	render: innerScene.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await inner.find("c-2");
		selectIn(body, "c-1", 6, 10);
		const code = copied(body);
		selectIn(body, "c-2", 2);
		clip(body, "paste", code);
		const [, second] = await saveBody(canvasElement, innerScene);
		expect(second?.content).toEqual([text("코드"), text("name", [TIP])]);
	},
};
