import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import {
	bodyScene,
	caretIn,
	clip,
	EditorHarness,
	findBody,
	press,
	putCaret,
	saveBody,
	selectTextInEditor,
	slash,
} from "./story-harness.tsx";

// 위첨자 · 아래첨자 · 각주(docs/acceptance/admin/pages/editor/blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Footnote",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

type Inline = NonNullable<Block["content"]>[number];

const text = (value: string): Inline => ({ type: "text", text: value });
const ref = (id: string): Inline => ({ type: "footnoteRef", id });
const paragraph = (id: string, ...content: Inline[]): Block => ({ id, type: "paragraph", content });
const footnote = (id: string, value: string): Block => ({ id, type: "footnote", content: [text(value)] });

/** 아래 각주들을 보이는 글로(`1.첫 출처`). */
const notesOf = (body: HTMLElement) =>
	within(body)
		.queryAllByRole("listitem")
		.map((item) => item.textContent);

const badges = (body: HTMLElement, number: number) => within(body).queryAllByRole("link", { name: `각주 ${number}` });

const plain = bodyScene([paragraph("p-1", text("H2O 제곱 취소"))]);

export const SupAndSub: Story = {
	name: "ADM-BLK-14 선택 서식 막대에서 위첨자와 아래첨자를 적용하고 해제한다",
	render: plain.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		selectTextInEditor(canvasElement, "2");
		await press("아래첨자");
		selectTextInEditor(canvasElement, "제곱");
		await press("위첨자");
		selectTextInEditor(canvasElement, "취소");
		await waitFor(() => {
			if (screen.getByRole("button", { name: "위첨자" }).ariaPressed !== "false") throw new Error("아직 앞 선택이다");
		});
		await press("위첨자");
		const pressed = screen.getByRole("button", { name: "위첨자" }).ariaPressed;
		await press("위첨자");
		// ADM-BLK-14.1
		expect([pressed, screen.getByRole("button", { name: "위첨자" }).ariaPressed]).toEqual(["true", "false"]);
		// ADM-BLK-14.2
		expect((await saveBody(canvasElement, plain))[0]?.content).toEqual([
			text("H"),
			{ type: "text", text: "2", marks: [{ type: "sub" }] },
			text("O "),
			{ type: "text", text: "제곱", marks: [{ type: "sup" }] },
			text(" 취소"),
		]);
	},
};

const twoParagraphs = bodyScene([paragraph("p-1", text("첫 문단")), paragraph("p-2", text("둘째 문단"))]);

export const InsertAndJump: Story = {
	name: "ADM-BLK-15 서식 막대나 슬래시 각주로 각주를 넣고 번호순 하단 각주와 양방향 이동을 사용한다",
	render: twoParagraphs.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p:nth-of-type(2)"));
		await slash("각주");
		const focused = [caretIn("li") !== null];
		await userEvent.keyboard("둘째 출처");
		selectTextInEditor(canvasElement, "첫");
		await press("각주");
		focused.push(caretIn("li") !== null);
		await userEvent.keyboard("첫 출처");
		// ADM-BLK-15.1
		expect([focused, notesOf(body)]).toEqual([
			[true, true],
			["1.첫 출처", "2.둘째 출처"],
		]);

		await userEvent.click(badges(body, 1)[0] as HTMLElement);
		const note = await waitFor(() => {
			const item = caretIn("li");
			if (!item) throw new Error("커서가 아직 각주로 가지 않았다");
			return item.textContent;
		});
		await press("각주 1의 본문 자리로");
		// ADM-BLK-15.2
		expect([note, caretIn("p")?.textContent]).toEqual(["1.첫 출처", "첫 문단"]);

		const blocks = await saveBody(canvasElement, twoParagraphs);
		const refs = blocks.flatMap((block) =>
			(block.content ?? []).flatMap((inline) => (inline.type === "footnoteRef" ? [inline.id] : [])),
		);
		const textById = new Map(blocks.map((block) => [block.id, block.type === "footnote" ? block.content : null]));
		// ADM-BLK-15.3
		expect(refs.map((id) => textById.get(id))).toEqual([[text("첫 출처")], [text("둘째 출처")]]);
	},
};

const distant = bodyScene([
	paragraph("p-1", text("첫 문단"), ref("fn-1")),
	...Array.from({ length: 40 }, (_, index) => paragraph(`m-${index}`, text(`중간 문단 ${index + 1}`))),
	footnote("fn-1", "첫 출처"),
]);

export const JumpWithoutSelecting: Story = {
	name: "회귀: 본문 각주 번호를 누르면 번호가 골라지지 않고 화면 밖 각주가 보이며 글 끝에 커서가 선다",
	render: distant.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const badge = badges(body, 1)[0] as HTMLElement;
		const picked: boolean[] = [];
		const watch = new MutationObserver((changes) => {
			picked.push(changes.some(({ oldValue }) => oldValue?.includes("ProseMirror-selectednode")));
		});
		watch.observe(body, { subtree: true, attributeFilter: ["class"], attributeOldValue: true });
		const { left, top, width, height } = badge.getBoundingClientRect();
		const coords = { clientX: left + width / 2, clientY: top + height / 2 };
		await userEvent.pointer({ target: badge, coords, keys: "[MouseLeft]" });
		await waitFor(
			() => {
				const note = caretIn("li")?.getBoundingClientRect();
				// 스크롤 칸 아래 끝의 흐려진 32px에도 가리지 않는다.
				const scroller = canvasElement.querySelector('[data-slot="scroll-area-viewport"]')?.getBoundingClientRect();
				expect(note && scroller && note.top >= 0 && note.bottom <= scroller.bottom - 32).toBe(true);
			},
			{ timeout: 5000 },
		);
		watch.disconnect();
		await userEvent.keyboard("!");
		expect([picked.includes(true), notesOf(body)]).toEqual([false, ["1.첫 출처!"]]);
	},
};

const paired = bodyScene([
	paragraph("p-1", text("본문"), ref("fn-1")),
	{ id: "q-1", type: "quote", children: [paragraph("p-2", text("인용"), ref("fn-1"))] },
	{ id: "t-1", type: "table", attrs: { rows: [[[text("칸"), ref("fn-1")]]] } },
	paragraph("p-3", text("다른 문단"), ref("fn-2")),
	footnote("fn-1", "첫 출처"),
	footnote("fn-2", "둘째 출처"),
]);

export const RemoveTogether: Story = {
	name: "ADM-BLK-16 하단 각주 지우기나 본문 마지막 참조 삭제로 각주와 참조를 함께 지우고 되돌리기로 복구한다",
	render: paired.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const before = badges(body, 1).length;
		await press("각주 1 지우기");
		// ADM-BLK-16.1
		expect([before, within(body).getAllByRole("link").length, notesOf(body)]).toEqual([3, 1, ["1.둘째 출처"]]);

		const last = [...body.querySelectorAll("p")].find((each) => each.textContent?.startsWith("다른 문단"));
		await putCaret(last);
		await userEvent.keyboard("{Backspace}");
		const removed = [within(body).queryAllByRole("link").length, notesOf(body).length];
		await press("되돌리기");
		const blocks = await saveBody(canvasElement, paired);
		// ADM-BLK-16.2
		expect([removed, blocks.find((block) => block.id === "p-3")?.content, blocks.at(-1)]).toEqual([
			[0, 0],
			[text("다른 문단"), ref("fn-2")],
			footnote("fn-2", "둘째 출처"),
		]);
	},
};

const oneNote = bodyScene([paragraph("p-1", text("본문"), ref("fn-1")), footnote("fn-1", "첫 출처")]);

export const NoNestedFootnote: Story = {
	name: "ADM-BLK-26 각주 본문 안에서는 중첩 각주를 넣을 수 없다",
	render: oneNote.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		await waitFor(() => selectTextInEditor(canvasElement, "출처"));
		const toolbar = within(await screen.findByRole("toolbar", { name: "글자 서식" }));
		// ADM-BLK-26.1
		expect([
			toolbar.queryByRole("button", { name: "위첨자" }) !== null,
			toolbar.queryByRole("button", { name: "각주" }),
		]).toEqual([true, null]);
	},
};

const moved = bodyScene([
	paragraph("p-1", text("첫 문단"), ref("fn-1")),
	paragraph("p-2", text("둘째 문단"), ref("fn-2")),
	footnote("fn-1", "첫 출처"),
	footnote("fn-2", "둘째 출처"),
]);

export const CutAndPaste: Story = {
	name: "회귀: 각주가 달린 문단을 잘라 다른 곳에 붙이면 각주도 따라온다",
	render: moved.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const [first, second] = body.querySelectorAll("p");
		const clipboard = new DataTransfer();
		await putCaret(first);
		window.getSelection()?.setBaseAndExtent(first as Node, 0, first as Node, first?.childNodes.length ?? 0);
		document.dispatchEvent(new Event("selectionchange"));
		clip(body, "cut", clipboard);
		await waitFor(() => {
			if (notesOf(body).length !== 1) throw new Error("각주가 아직 남아 있다");
		});
		await putCaret(second);
		clip(body, "paste", clipboard);
		await waitFor(() => {
			expect(notesOf(body)).toEqual(["1.둘째 출처", "2.첫 출처"]);
		});
		await press("되돌리기");
		await waitFor(() => {
			expect(notesOf(body)).toEqual(["1.둘째 출처"]);
		});
		await press("다시 실행");
		const blocks = await saveBody(canvasElement, moved);
		expect(blocks.filter((block) => block.type === "footnote")).toEqual([
			footnote("fn-1", "첫 출처"),
			footnote("fn-2", "둘째 출처"),
		]);
	},
};
