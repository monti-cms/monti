import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { mediaFile } from "./story-fixtures.ts";
import {
	bodyScene,
	chooseInMenu,
	EditorHarness,
	EMPTY_PARAGRAPH,
	findBody,
	line,
	openBlockMenu,
	pasteHtml,
	pick,
	putCaret,
	saveBody,
	slash,
	text,
} from "./story-harness.tsx";

// 블록이 놓이는 자리와 붙여넣은 블록 데이터의 회귀 시험. AC에 없는 조건이라 번호를 달지 않는다.

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Structure",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const item = (id: string, ...children: Block[]): Block => ({ id, type: "listItem", children });
const textOf = (block: Block): string =>
	(block.content ?? []).map((inline) => ("text" in inline ? inline.text : "")).join("") +
	(block.children ?? []).map(textOf).join("|");

/** 최상위 블록의 종류와 글. */
const outline = (blocks: readonly Block[]) => blocks.map((block) => [block.type, textOf(block)]);

const table: Block = { id: "t-1", type: "table", attrs: { rows: [[[text("가")], []]] } };
const cells = bodyScene([
	table,
	{ ...line("p-1", ""), content: [text("본문"), { type: "footnoteRef", id: "fn-1" }] },
	{ id: "fn-1", type: "footnote", content: [] },
]);

export const DividerStaysText: Story = {
	name: "회귀: 표 칸과 각주에서 ---를 치면 글자로 남고 표가 쪼개지지 않는다",
	render: cells.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelectorAll("td")[1]);
		await userEvent.keyboard("---");
		await putCaret(body.querySelector("li [data-node-view-content-react]"));
		await userEvent.keyboard("*** ");
		const blocks = await saveBody(canvasElement, cells);
		expect(blocks.map((block) => block.type)).toEqual(["table", "paragraph", "footnote"]);
		expect([blocks[0]?.attrs?.rows, textOf(blocks[2] as Block)]).toEqual([[[[text("가")], [text("---")]]], "*** "]);
	},
};

const listed = bodyScene([
	{
		id: "l-1",
		type: "orderedList",
		attrs: { start: 3 },
		children: [
			item("i-1", line("p-1", "하나")),
			item("i-2", { ...EMPTY_PARAGRAPH, id: "p-2" }),
			item("i-3", line("p-3", "셋")),
		],
	},
	{ id: "q-1", type: "quote", children: [line("p-4", "인용 앞"), line("p-5", "인용 뒤")] },
]);

export const BreakOutOfContainers: Story = {
	name: "회귀: 목록이나 인용 안에서 구분선과 표를 넣으면 그 자리에서 갈라 본문에 바로 놓는다",
	render: listed.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelectorAll("ol > li")[1]?.querySelector("p"));
		await userEvent.keyboard("---");
		await putCaret(within(body).getByText("셋"));
		await userEvent.keyboard(" ");
		await slash("표");
		await userEvent.keyboard("칸");
		await putCaret(within(body).getByText("인용 앞"));
		await userEvent.keyboard(" ");
		await slash("구분선");
		const blocks = await saveBody(canvasElement, listed);
		expect(outline(blocks)).toEqual([
			["orderedList", "하나"],
			["divider", ""],
			["paragraph", ""],
			["orderedList", "셋 "],
			["table", ""],
			["paragraph", ""],
			["quote", "인용 앞 "],
			["divider", ""],
			["paragraph", ""],
			["quote", "인용 뒤"],
		]);
		const lists = blocks.filter((block) => block.type === "orderedList");
		expect([lists.map((list) => list.attrs?.start), new Set(blocks.map((block) => block.id)).size]).toEqual([
			[3, 4],
			blocks.length,
		]);
		await userEvent.hover(body.querySelector("table td") as Element);
		expect((await screen.findByRole("button", { name: "표 메뉴" })).isConnected).toBe(true);
	},
};

const nested = bodyScene(
	[
		{
			id: "l-1",
			type: "checklist",
			children: [
				item("i-1", line("p-1", "바깥"), {
					id: "l-2",
					type: "bulletList",
					children: [item("i-2", line("p-2", "안쪽")), item("i-3", line("p-3", "안쪽 끝"))],
				}),
				item("i-4", line("p-4", "다음")),
			],
		},
	],
	[mediaFile("shot-1", "shot-1.png", "image/png")],
);

export const BreakOutOfNestedList: Story = {
	name: "회귀: 겹친 목록 안에서 넣은 이미지는 바깥 항목을 쪼개지 않고 그 아래 본문에 놓인다",
	render: nested.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(within(body).getByText("안쪽"));
		await userEvent.keyboard(" ");
		await slash("이미지");
		await pick("shot-1.png");
		const blocks = await saveBody(canvasElement, nested);
		expect(outline(blocks)).toEqual([
			["checklist", "바깥|안쪽 |안쪽 끝"],
			["image", ""],
			["paragraph", ""],
			["checklist", "다음"],
		]);
	},
};

const shapes = bodyScene([
	{ id: "l-1", type: "bulletList", children: [] },
	{ id: "l-2", type: "orderedList", children: [item("i-1", line("c-1", "코드", "codeBlock"))] },
	{
		id: "l-3",
		type: "checklist",
		children: [item("i-2", line("p-1", "할 일"), line("c-2", "const a", "codeBlock"))],
	},
	{ id: "l-4", type: "checklist", children: [item("i-3", line("h-1", "제목", "heading", { level: 2 }))] },
]);

export const OpenStoredListShapes: Story = {
	name: "회귀: 비었거나 문단으로 시작하지 않는 목록을 열어도 글을 고치고 저장할 수 있다",
	render: shapes.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(within(body).getByRole("checkbox", { name: "할 일 완료" }));
		await userEvent.type(within(body).getByRole("textbox", { name: "언어" }), "ts");
		await putCaret(body.querySelector("ul li p"));
		await userEvent.keyboard("채움");
		const blocks = await saveBody(canvasElement, shapes);
		expect(outline(blocks)).toEqual([
			["bulletList", "채움"],
			["orderedList", "코드"],
			["checklist", "할 일|const a"],
			["checklist", "제목"],
		]);
		const [todo] = blocks[2]?.children ?? [];
		expect([todo?.attrs, todo?.children?.[1]?.attrs, blocks[3]?.children?.[0]?.children?.[0]?.type]).toEqual([
			{ checked: true },
			{ language: "ts" },
			"heading",
		]);
	},
};

const callout: Block = { id: "call", type: "callout", attrs: { tone: "info" } };
const custom = bodyScene([callout, line("p-1", "글")]);

export const DuplicateCustomBlock: Story = {
	name: "회귀: 편집기가 모르는 블록을 복제하면 복제본이 새 id를 받는다",
	render: custom.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await openBlockMenu(body.querySelector("[data-monti-raw-block]"));
		await chooseInMenu("복제");
		const drawn = [...body.querySelectorAll("[data-monti-raw-block]")].map((each) =>
			each.getAttribute("data-block-id"),
		);
		const blocks = await saveBody(canvasElement, custom);
		expect([blocks[0], { ...blocks[1], id: "call" }, blocks.length]).toEqual([callout, callout, 3]);
		expect([new Set(drawn).size, blocks.slice(0, 2).map((block) => block.id)]).toEqual([2, drawn]);
	},
};

const MEDIA_ID = "00000003-0000-4000-8000-000000000001";
const attr = (value: unknown) => JSON.stringify(value).replaceAll('"', "&quot;");
const media = (attrs: unknown) => `<div data-monti-media="image" data-monti-attrs="${attr(attrs)}"></div>`;
const raw = (value: unknown) => `<div data-monti-raw-block="x" data-monti-raw="${attr(value)}">[x]</div>`;
const pasting = bodyScene([EMPTY_PARAGRAPH], [mediaFile(MEDIA_ID, "shot.png", "image/png")]);

export const PasteOnlySavableData: Story = {
	name: "회귀: 붙여넣은 HTML에서 저장할 수 없는 링크 공백, 미디어 id, 블록 데이터를 걸러낸다",
	render: pasting.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(body);
		pasteHtml(
			body,
			[
				'<p>앞 <a href=" https://x.dev/a\n">문서</a></p>',
				media({ mediaId: MEDIA_ID, alt: "강가" }),
				media({ mediaId: "../../etc/passwd", alt: "가짜" }),
				raw({ id: "ok", type: "callout" }),
				raw({ id: "bad", type: "" }),
				raw({ id: "bad", type: "callout", attrs: { mediaId: "shot-1" } }),
				`<p data-extra-attrs="${attr({ mediaId: "shot-1", tone: "info" })}">뒤</p>`,
			].join(""),
		);
		await waitFor(() => {
			if (!body.textContent?.includes("뒤")) throw new Error("아직 붙지 않았다");
		});
		const blocks = await saveBody(canvasElement, pasting);
		expect(blocks.map(({ type, attrs, content }) => [type, attrs ?? content])).toEqual([
			["paragraph", [text("앞 "), text("문서", [{ type: "link", href: "https://x.dev/a" }])]],
			["image", { mediaId: MEDIA_ID, alt: "강가" }],
			["callout", undefined],
			["paragraph", { tone: "info" }],
		]);
	},
};

const longBody = bodyScene(
	Array.from({ length: 40 }, (_, index) => line(`p-${index}`, index === 30 ? "끝줄낱말 다음" : `문단 ${index}`)),
);

/** 본문과 그 스크롤 칸, 칸 아래 끝의 자리. */
async function scrolledBody(canvasElement: HTMLElement) {
	const body = await findBody(canvasElement);
	const scroller = body.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
	if (!scroller) throw new Error("스크롤 칸이 없다");
	return { body, scroller, edge: scroller.getBoundingClientRect().bottom };
}

/** 같은 자리를 `times`번 누른다. 누를 때마다 그 자리에 있는 것이 눌린다. */
function clickAt(at: { clientX: number; clientY: number }, times: number) {
	for (let detail = 1; detail <= times; detail++) {
		const press = { ...at, detail, button: 0, buttons: 1 };
		fireEvent.mouseDown(document.elementFromPoint(at.clientX, at.clientY) ?? document.body, press);
		fireEvent.mouseUp(document.elementFromPoint(at.clientX, at.clientY) ?? document.body, { ...press, buttons: 0 });
	}
}

/** 본문에서 `word`의 화면 자리. */
function wordBox(body: HTMLElement, word: string): DOMRect {
	const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		const from = node.data.indexOf(word);
		if (from < 0) continue;
		const range = document.createRange();
		range.setStart(node, from);
		range.setEnd(node, from + word.length);
		return range.getBoundingClientRect();
	}
	throw new Error(`본문에 없다: ${word}`);
}

export const PressKeepsScroll: Story = {
	name: "회귀: 화면 맨 아래에 걸친 줄을 두 번 누르면 스크롤되지 않고 그 낱말이 골라지며, 글을 치면 그 줄이 보이게 스크롤한다",
	render: longBody.render,
	play: async ({ canvasElement }) => {
		const { body, scroller, edge } = await scrolledBody(canvasElement);
		// 낱말의 위쪽 6px만 보이게 걸친다.
		scroller.scrollTop += wordBox(body, "끝줄낱말").top - (edge - 6);
		const start = scroller.scrollTop;
		const word = wordBox(body, "끝줄낱말");
		clickAt({ clientX: word.left + word.width / 2, clientY: edge - 3 }, 2);
		expect([window.getSelection()?.toString(), scroller.scrollTop]).toEqual(["끝줄낱말", start]);

		await userEvent.keyboard("새");
		await waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(start));
	},
};

export const DragStillScrolls: Story = {
	name: "회귀: 글을 끌어 고르다 화면 아래 끝에 닿으면 스크롤한다",
	render: longBody.render,
	play: async ({ canvasElement }) => {
		const { body, scroller, edge } = await scrolledBody(canvasElement);
		// 끌어 닿을 곳이 줄 사이 틈이 되지 않게, 한 줄을 아래 끝에 걸친다.
		scroller.scrollTop += wordBox(body, "끝줄낱말").top - (edge - 6);
		const start = scroller.scrollTop;
		const word = wordBox(body, "문단 25");
		const from = { clientX: word.left + 2, clientY: word.top + word.height / 2 };
		fireEvent.mouseDown(document.elementFromPoint(from.clientX, from.clientY) ?? body, { ...from, buttons: 1 });
		const to = { clientX: word.right, clientY: edge - 4 };
		fireEvent.mouseMove(document.elementFromPoint(to.clientX, to.clientY) ?? body, { ...to, buttons: 1 });
		const scrolled = scroller.scrollTop;
		fireEvent.mouseUp(document, to);
		expect(scrolled).toBeGreaterThan(start);
	},
};
