import type { RenderComponents } from "@monti-cms/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { MediaWorkspace } from "../../../entities/media/ui/media-workspace.tsx";
import type { EditorCodeBlockConfig, EditorCodeBlockProps } from "../../../shared/lib/editor-code-block.ts";
import { type SiteBlocks, SiteBlocksContext } from "../../../shared/lib/site-blocks.ts";
import { SourceBlockPreview } from "./body-editor.tsx";
import { CODE_MARKS, codeProbe, pasteText, selectIn } from "./code-story.tsx";
import { ENTRY_ID, recordCalls, seedFixtures } from "./story-fixtures.ts";
import {
	bodyScene,
	EditorHarness,
	EditorProviders,
	editorOf,
	editorScene,
	findBody,
	focusReturns,
	line,
	press,
	saveBody,
	text,
} from "./story-harness.tsx";

// 사이트의 코드 편집기(`codeEditor`)와 본문이 주고받는 것(docs/acceptance/admin/pages/editor/custom-blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/CodeEditor",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

type TextEdit = Parameters<NonNullable<EditorCodeBlockConfig["onTextEdit"]>>[0];

const code = (id: string, value: string, attrs: Block["attrs"]): Block => line(id, value, "codeBlock", attrs);
const newlines = (value: string) => value.split("\n").length - 1;

const edits: TextEdit[] = [];
/** 읽으면 오류를 던지는 속성이 든 값. */
const hostile = () => ({
	get attrs(): never {
		throw new Error("속성을 읽지 못했다");
	},
});
/** 저장할 수 없는 값: 클래스의 인스턴스. */
class Unsavable {
	name = "focus";
}
/** 저장할 수 있는지 확인하며 속성을 읽는 횟수. */
const READS = 3;
/** 확인하는 동안은 읽히다가 적으려고 다시 읽으면 오류를 던지는 속성. */
const fickle = () => {
	let reads = 0;
	return {
		get lines() {
			reads += 1;
			if (reads > READS) throw new Error("속성을 다시 읽지 못했다");
			return {};
		},
	};
};
/** 바뀐 줄 아래의 줄 효과를 늘거나 준 줄 수만큼 옮긴다. */
const moveLines: EditorCodeBlockConfig["onTextEdit"] = (edit) => {
	edits.push(edit);
	const { attrs, before, from, to, inserted } = edit;
	if (attrs.mode === "throw") throw new Error("효과를 옮기지 못했다");
	if (attrs.mode === "invalid") return { language: 1 };
	if (attrs.mode === "getter") return { lines: hostile() };
	if (attrs.mode === "fickle") return fickle();
	if (attrs.mode === "instance") return { lines: new Unsavable() };
	const at = newlines(before.slice(0, from)) + 1;
	const shift = newlines(inserted) - newlines(before.slice(from, to));
	const lines = Object.entries((attrs.lines ?? {}) as Record<string, unknown>);
	return { lines: Object.fromEntries(lines.map(([n, value]) => [Number(n) > at ? Number(n) + shift : n, value])) };
};

class CustomContent {
	content = [text("unexpected text")];
	attrs = {};
}

const settleHostile: EditorCodeBlockConfig["onFirstMark"] = ({ block }) =>
	block.attrs?.mode === "instance"
		? { content: [text("z")], attrs: { lines: new Unsavable() } }
		: block.attrs?.mode === "topInstance"
			? (new CustomContent() as never)
			: Object.assign(hostile(), { content: [] });

const LETTERS = "a\nb\nc\nd";
const LINES = { "3": ["focus"] };
const RAW = "// [!code focus]\nconst a = 1;";
const tracked = codeProbe(moveLines);
const trackedScene = bodyScene(
	[
		code("top", LETTERS, { lines: LINES }),
		{ id: "explorer", type: "codeExplorer", children: [code("nested", LETTERS, { lines: LINES })] },
		code("raw", RAW, { language: "ts" }),
		code("throws", "x", { mode: "throw" }),
		code("invalid", "x", { mode: "invalid" }),
		code("getter", "x", { mode: "getter" }),
		code("fickle", "x", { mode: "fickle" }),
		code("instance", "x", { mode: "instance" }),
		code("topInstance", "x", { mode: "topInstance" }),
	],
	[],
	{
		site: {
			...CODE_MARKS,
			blocks: [{ type: "codeExplorer", holds: "blocks", children: ["codeBlock"] }],
			components: { codeExplorer: ({ children }) => <div>{children}</div> } as RenderComponents,
			codeEditor: { ...tracked.codeEditor, onFirstMark: settleHostile },
		},
	},
);

/** 블록의 지금 코드와 속성. */
const now = (id: string) => [tracked.views[id]?.code, tracked.views[id]?.block.attrs];

/** 브라우저가 한글을 조합할 때처럼 이벤트 사이에 글자를 DOM에 바로 적는다. */
async function compose(body: HTMLElement, id: string) {
	selectIn(body, id, LETTERS.length);
	const letters = document
		.createTreeWalker(body.querySelector(`[data-code="${id}"]`) as Node, NodeFilter.SHOW_TEXT)
		.nextNode() as Text;
	body.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
	for (const typed of ["ㅎ", "하", "한"]) {
		letters.data = `${LETTERS}${typed}`;
		window.getSelection()?.collapse(letters, letters.length);
		await new Promise((resolve) => setTimeout(resolve, 60));
	}
	body.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "한" }));
}

interface TextChange {
	run: (body: HTMLElement, id: string) => void | Promise<void>;
	after: [code: string, lines: object];
	told: readonly [from: number, to: number, inserted: string][];
}

const CHANGES: Record<string, TextChange> = {
	"여러 줄 붙여넣기": {
		run: (body, id) => {
			selectIn(body, id, 1);
			pasteText(body, "x\ny");
		},
		after: ["ax\ny\nb\nc\nd", { "4": ["focus"] }],
		told: [[1, 1, "x\ny"]],
	},
	"줄 지우기": {
		run: (body, id) => {
			selectIn(body, id, 1, 3);
			editorOf(body).commands.deleteSelection();
		},
		after: ["a\nc\nd", { "2": ["focus"] }],
		told: [[1, 3, ""]],
	},
	"떨어진 두 곳": {
		run: (body, id) => {
			selectIn(body, id, 1);
			const { state, view } = editorOf(body);
			const { from } = state.selection;
			view.dispatch(state.tr.insertText("\nx", from).insertText("\ny", from + 2 + 6));
		},
		after: ["a\nx\nb\nc\nd\ny", { "4": ["focus"] }],
		told: [
			[1, 1, "\nx"],
			[9, 9, "\ny"],
		],
	},
	"한글 조합": {
		run: compose,
		after: [`${LETTERS}한`, LINES],
		told: [
			[7, 7, "ㅎ"],
			[7, 8, "하"],
			[7, 8, "한"],
		],
	},
};

const BAD_ATTRS: Record<string, unknown> = {
	"객체가 아닌 값": null,
	"프로토타입 키": JSON.parse('{"__proto__":{"x":1}}'),
	"글자가 아닌 언어": { language: 1 },
	"유한하지 않은 수": { lineNumbers: { from: Number.NaN } },
	"잘못된 mediaId": { mediaId: "x" },
};
const BAD_CONTENT: Record<string, unknown> = {
	"글자가 아닌 인라인": [{ type: "hardBreak" }],
	"코드 밖의 마크": [text("a", [{ type: "tooltip", text: "설명" }])],
	"등록하지 않은 마크": [text("a", [{ type: "unknown" }])],
	"정의에 맞지 않는 마크": [text("a", [{ type: "codeTip", text: "" }])],
};

/** 변경을 하고, 되돌리고, 다시 실행하고, 다시 되돌린 때마다의 블록과 그동안 알린 것. */
async function runChange(body: HTMLElement, id: string, { run, after }: TextChange) {
	/** `code`가 될 때까지 기다린다. 한글 조합은 여러 번에 나누어 바뀐다. */
	const step = async (act: () => unknown, code: unknown) => {
		await act();
		await waitFor(() => {
			if (now(id)[0] !== code) throw new Error(`코드가 아직 ${JSON.stringify(now(id)[0])}이다`);
		});
		return now(id);
	};
	const [start] = now(id);
	edits.length = 0;
	const states = [await step(() => run(body, id), after[0])];
	for (const [name, code] of [
		["되돌리기", start],
		["다시 실행", after[0]],
		["되돌리기", start],
	] as const)
		states.push(await step(() => press(name), code));
	return { states, calls: edits.map(({ from, to, inserted }) => [from, to, inserted]) };
}

export const TextTracking: Story = {
	name: "ADM-CBL-27 codeEditor의 onTextEdit·setAttrs·materialize가 단계별 편집 추적·1회 되돌리기·입력 검증과 예외 격리를 보장한다",
	render: trackedScene.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await tracked.find("invalid");
		for (const id of ["top", "nested"]) {
			for (const change of Object.values(CHANGES)) {
				const [start, changed] = [now(id), [change.after[0], { lines: change.after[1] }]];
				const { states, calls } = await runChange(body, id, change);
				// ADM-CBL-27.1
				expect(states).toEqual([changed, start, changed, start]);
				// ADM-CBL-27.1
				expect(calls).toEqual(change.told);
			}
		}

		const clean = [
			text("const", [{ type: "bold" }]),
			text(" "),
			text("a", [{ type: "codeTip", text: "설명" }]),
			text(" = 1;"),
		];
		// ADM-CBL-27.2
		expect(tracked.views.raw?.materialize({ content: clean, attrs: { lines: { "1": ["focus"] } } })).toBe(true);
		// ADM-CBL-27.2
		await waitFor(() =>
			expect([tracked.views.raw?.block.content, tracked.views.raw?.block.attrs]).toEqual([
				clean,
				{ language: "ts", lines: { "1": ["focus"] } },
			]),
		);
		await press("되돌리기");
		// ADM-CBL-27.2
		await waitFor(() => expect(now("raw")).toEqual([RAW, { language: "ts" }]));

		const before = editorOf(body).getJSON();
		const { raw } = tracked.views;
		const answers = [
			...Object.entries(BAD_ATTRS).flatMap(([name, bad]) => {
				const attrs = bad as Record<string, unknown>;
				return [[name, raw?.setAttrs(attrs), raw?.materialize({ content: [text("a")], attrs })]];
			}),
			...Object.entries(BAD_CONTENT).map(([name, bad]) => [
				name,
				raw?.materialize({ content: bad as never, attrs: {} }),
			]),
		];
		// ADM-CBL-27.3
		expect(answers.filter(([, ...results]) => results.some((result) => result !== false))).toEqual([]);
		// ADM-CBL-27.3
		expect(editorOf(body).getJSON()).toEqual(before);
		const errors: string[] = [];
		const note = ({ message }: ErrorEvent) => errors.push(message);
		window.addEventListener("error", note);
		for (const id of ["throws", "invalid", "getter", "fickle", "instance"]) {
			selectIn(body, id, 1);
			await focusReturns(body);
			await userEvent.keyboard("y");
		}
		for (const id of ["getter", "instance", "topInstance"]) {
			selectIn(body, id, 0, id === "topInstance" ? 1 : 2);
			await press("굵게");
		}
		window.removeEventListener("error", note);
		// ADM-CBL-27.3
		expect(errors).toEqual([]);
		const saved = await saveBody(canvasElement, trackedScene);
		// ADM-CBL-27.3
		expect(saved.slice(-6)).toEqual([
			code("throws", "xy", { mode: "throw" }),
			code("invalid", "xy", { mode: "invalid" }),
			{ ...code("getter", "xy", { mode: "getter" }), content: [text("xy", [{ type: "bold" }])] },
			code("fickle", "xy", { mode: "fickle" }),
			{ ...code("instance", "xy", { mode: "instance" }), content: [text("xy", [{ type: "bold" }])] },
			{ ...code("topInstance", "x", { mode: "topInstance" }), content: [text("x", [{ type: "bold" }])] },
		]);
	},
};

const SECRET = "코드 편집기의 비밀 스택";
const painted = codeProbe(moveLines);
const paintedSite: SiteBlocks = {
	...CODE_MARKS,
	codeEditor: {
		...painted.codeEditor,
		Editor: (props: EditorCodeBlockProps) => {
			if (props.block.attrs?.broken === true) throw new Error(SECRET);
			return painted.codeEditor.Editor(props);
		},
	},
};
const PAINTED = code("c-1", "const a = 1;", { language: "ts" });
const paintedScene = editorScene(
	(fixtures) => {
		const entry = fixtures.entries.find(({ id }) => id === ENTRY_ID);
		const snapshot = fixtures.publishedSnapshots?.[ENTRY_ID];
		if (!entry || !snapshot) throw new Error("발행한 글이 없다");
		entry.body = { blocks: [PAINTED] };
		snapshot.body = { blocks: [{ ...PAINTED, id: "published" }] };
	},
	{ site: paintedSite },
);
let showPreview: () => void = () => {};
/** 열린 편집기의 `codeEditor`를 바꾼다. */
let connect: (codeEditor: SiteBlocks["codeEditor"]) => void = () => {};

/** 편집 화면을 보이다가, 원문 블록의 읽기 전용 미리보기로 바꾼다. */
function PaintedScene() {
	const [scene] = useState(paintedScene.render);
	const [site, setSite] = useState(paintedSite);
	connect = (codeEditor) => setSite({ ...paintedSite, codeEditor });
	const [client] = useState(() => recordCalls(seedFixtures()).client);
	const [isPreview, setPreview] = useState(false);
	showPreview = () => setPreview(true);
	if (!isPreview) return <SiteBlocksContext value={site}>{scene.props.children}</SiteBlocksContext>;
	return (
		<EditorProviders client={client}>
			<SiteBlocksContext value={paintedSite}>
				<MediaWorkspace>
					<SourceBlockPreview block={{ ...PAINTED, id: "preview" }} />
				</MediaWorkspace>
			</SiteBlocksContext>
		</EditorProviders>
	);
}

/** 코드에 덧그려진 장식들: 글자와 붙은 속성. */
const drawnOn = (canvasElement: HTMLElement) =>
	[...canvasElement.querySelectorAll("[data-monti-code] [data-node-view-content] span")].map((span) => [
		span.textContent,
		// ProseMirror는 요소를 다시 쓸 때 빈 `style`을 남긴다.
		Object.fromEntries(
			[...span.attributes]
				.filter(({ name, value }) => name !== "style" || value !== "")
				.map(({ name, value }) => [name, value.replace(/;$/, "")]),
		),
	]);

const paint = (from: number, to: number, attrs: Record<string, string>) => ({ from, to, attrs });
const RED = "--shiki-light: #ff0000";

export const CodeDecorations: Story = {
	name: "ADM-CBL-28 setDecorations의 엄격 화이트리스트·오프셋 보정·수명 폐기·오류 폴백 장식 정리와 읽기 전용 쓰기 차단을 보장한다",
	parameters: { layoutLint: { allowConsoleError: [SECRET] } },
	render: () => <PaintedScene />,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const { setDecorations } = await painted.find("c-1");
		setDecorations([
			paint(0, 5, { "data-token": "", style: `${RED}; background: url(javascript:alert(1))` }),
			paint(6, 7, { "data-effect": "bold", "data-code-wavy": "error", "data-block-id": "x", onclick: "alert(1)" }),
			paint(8, 9, { "data-code-hidden": "" }),
			paint(1.5, 3, { "data-effect": "italic" }),
			paint(Number.NaN, 3, { "data-effect": "italic" }),
			paint(9, 10, { "data-effect": "blink", "data-block-id": "x", style: "--shiki-light: var(--x)" }),
		]);
		// ADM-CBL-28.1
		expect(drawnOn(canvasElement)).toEqual([
			["const", { "data-token": "", style: RED }],
			["a", { "data-effect": "bold", "data-code-wavy": "error" }],
			["=", { "data-code-hidden": "" }],
		]);
		setDecorations([paint(-5, 9999, { "data-effect": "underline" })], { code: "const a = 1;", language: "ts" });
		const whole = [["const a = 1;", { "data-effect": "underline" }]];
		// ADM-CBL-28.1
		expect(drawnOn(canvasElement)).toEqual(whole);
		setDecorations([], { code: "이전 코드", language: "ts" });
		setDecorations([], { code: "const a = 1;", language: "js" });
		// ADM-CBL-28.1
		expect(drawnOn(canvasElement)).toEqual(whole);

		connect(undefined);
		await within(body).findByRole("textbox", { name: "언어" });
		// ADM-CBL-28.2
		await waitFor(() => expect(drawnOn(canvasElement)).toEqual([]));
		setDecorations([paint(0, 5, { "data-token": "" })]);
		// ADM-CBL-28.1
		expect(drawnOn(canvasElement)).toEqual([]);
		delete painted.views["c-1"];
		connect(paintedSite.codeEditor);
		const again = await painted.find("c-1");
		again.setDecorations([paint(0, 5, { "data-token": "" })]);
		setDecorations([]);
		// ADM-CBL-28.1
		expect(drawnOn(canvasElement)).toEqual([["const", { "data-token": "" }]]);

		again.setAttrs({ broken: true });
		await within(body).findByRole("textbox", { name: "언어" });
		// ADM-CBL-28.2
		await waitFor(() => expect(drawnOn(canvasElement)).toEqual([]));
		// 오류에서 회복한 뒤에도 실패 전에 받아 둔 `setDecorations`는 계속 버리고, 새 콜백만 받는다.
		delete painted.views["c-1"];
		editorOf(body).commands.command(({ tr, dispatch }) => {
			if (dispatch) tr.setNodeAttribute(0, "extraAttrs", null);
			return true;
		});
		const recovered = await painted.find("c-1");
		again.setDecorations([paint(0, 5, { "data-code-hidden": "" })]);
		// ADM-CBL-28.2
		expect(drawnOn(canvasElement)).toEqual([]);
		recovered.setDecorations([paint(0, 5, { "data-token": "" })]);
		// ADM-CBL-28.2
		expect(drawnOn(canvasElement)).toEqual([["const", { "data-token": "" }]]);

		const refuses = async (id: string) => {
			const view = await painted.find(id);
			const { textContent } = canvasElement;
			return [
				view.readOnly,
				view.setAttrs({ title: "새 이름" }),
				view.setCodeMark("bold"),
				view.materialize({ content: [text("a")], attrs: {} }),
				canvasElement.textContent === textContent,
			];
		};
		edits.length = 0;
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		// ADM-CBL-28.3
		expect(await refuses("published")).toEqual([true, false, false, false, true]);
		showPreview();
		// ADM-CBL-28.3
		expect([await refuses("preview"), edits]).toEqual([[true, false, false, false, true], []]);
	},
};
