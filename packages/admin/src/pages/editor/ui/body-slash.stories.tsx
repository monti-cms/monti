import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import {
	bodyScene,
	clip,
	EditorHarness,
	EMPTY_PARAGRAPH,
	findBody,
	line,
	pressEscape,
	putCaret,
	saveBody,
	text,
} from "./story-harness.tsx";

// 슬래시 메뉴 · 마크다운 입력 · 글쇠(docs/acceptance/admin/pages/editor/interaction.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Slash",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const findMenu = () => screen.findByRole("listbox", { name: "블록 넣기" });
const menuOpen = () => screen.queryByRole("listbox") !== null || screen.queryByText("맞는 블록이 없어요") !== null;

/** 종류와 글만 남긴 블록. */
const briefly = (blocks: readonly Block[]) =>
	blocks.map(({ type, content }) => [type, content?.map((inline) => ("text" in inline ? inline.text : "")).join("")]);

const intro = bodyScene([line("p-1", "소개")]);

export const SearchAndInsert: Story = {
	name: "ADM-INT-6 문단 안 어디서든 슬래시를 입력하면 묶음별 메뉴가 열리고 인라인·블록을 알맞은 자리에 넣는다",
	render: intro.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await userEvent.keyboard("/");
		const menu = await findMenu();
		const groups = within(menu)
			.getAllByRole("group")
			.map((group) => [
				group.firstElementChild?.textContent,
				...within(group)
					.getAllByRole("option")
					.map((option) => option.textContent),
			]);
		// ADM-INT-6.1
		expect(groups).toEqual([
			[
				"기본",
				"문단",
				"제목 1#",
				"제목 2##",
				"제목 3###",
				"목록-",
				"번호 목록1.",
				"할 일 목록[]",
				"인용>",
				"구분선---",
			],
			["미디어", "이미지", "파일"],
			["고급", "코드 블록```", "표", "각주"],
		]);
		await userEvent.keyboard("인용");
		await waitFor(() => {
			if (screen.getAllByRole("option").length !== 1) throw new Error("아직 걸러지지 않았다");
		});
		await userEvent.keyboard("{Enter}");
		const blocks = await saveBody(canvasElement, intro);
		// ADM-INT-6.2
		expect(
			blocks.map(({ type, content, children }) => [type, content ?? children?.map((child) => child.type)]),
		).toEqual([
			["paragraph", [text("소개")]],
			["quote", ["paragraph"]],
		]);
	},
};

const writing = bodyScene([EMPTY_PARAGRAPH]);

export const MarkdownInput: Story = {
	name: "ADM-INT-7 줄 처음 마크다운 입력과 인라인 백틱으로 블록과 코드를 만든다",
	render: writing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(body);
		await userEvent.keyboard("## 제목{Enter}[[] 할 일{Enter}{Enter}`code`");
		const blocks = await saveBody(canvasElement, writing);
		const check = blocks.find((block) => block.type === "checklist");
		// ADM-INT-7.1
		expect([
			blocks.map((block) => block.type),
			blocks[0]?.attrs?.level,
			check?.children?.map((item) => item.children?.[0]?.content),
			blocks.at(-1)?.content,
		]).toEqual([["heading", "checklist", "paragraph"], 2, [[text("할 일")]], [text("code", [{ type: "code" }])]]);
	},
};

const headed = bodyScene([line("p-1", "앞 문단"), line("h-1", "소제목", "heading", { level: 2 })]);

export const HeadingBackspace: Story = {
	name: "ADM-INT-8 제목 맨 앞에서 Backspace를 누르면 앞 문단과 합치지 않고 문단으로 바꾼다",
	render: headed.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("h2"), "start");
		await userEvent.keyboard("{Backspace}");
		// ADM-INT-8.1
		expect(await saveBody(canvasElement, headed)).toEqual([line("p-1", "앞 문단"), line("h-1", "소제목")]);
	},
};

const titled = bodyScene([line("p-1", "첫 문단")]);

export const TitleToBody: Story = {
	name: "ADM-INT-9 글 제목 마지막 줄에서 아래 화살표를 누르면 본문으로 커서가 이동한다",
	render: titled.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(within(canvasElement).getByRole("textbox", { name: "제목" }));
		await userEvent.keyboard("{ArrowDown}");
		await waitFor(() => {
			if (document.activeElement !== body) throw new Error("초점이 본문으로 가지 않았다");
		});
		await userEvent.keyboard("본문 입력");
		// ADM-INT-9.1
		expect(body.textContent).toBe("본문 입력첫 문단");
	},
};

const plain = bodyScene([
	line("p-1", "일반 문단"),
	{ id: "c-1", type: "codeBlock", content: [text("const a")] },
	{ id: "t-1", type: "table", attrs: { rows: [[[text("칸")]]] } },
	{ ...line("p-2", "끝"), content: [text("끝"), { type: "footnoteRef", id: "fn-1" }] },
	line("fn-1", "출처", "footnote"),
]);

export const SlashAsText: Story = {
	name: "ADM-INT-17 코드·표 셀·각주 안의 슬래시는 메뉴를 열지 않으며 4단계 제목 입력은 변환하지 않는다",
	render: plain.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const opened: boolean[] = [];
		/** 글 끝에 이어 치는 동안 메뉴가 한 번이라도 열렸는지 적는다. */
		const typeAt = async (element: Element | null, ...keys: string[]) => {
			await putCaret(element);
			for (const key of keys) {
				await userEvent.keyboard(key);
				await new Promise((resolve) => setTimeout(resolve, 50));
				opened.push(menuOpen());
			}
		};
		await typeAt(body.querySelector("pre code"), "/", "표");
		await typeAt(body.querySelector("td"), "/", "표");
		await typeAt(within(body).getByText("출처"), "/", "표");
		// ADM-INT-17.1
		expect([opened, body.querySelector("pre")?.textContent, body.querySelector("td")?.textContent]).toEqual([
			[false, false, false, false, false, false],
			"const a/표",
			"칸/표",
		]);

		await putCaret(body.querySelector("p"));
		await userEvent.keyboard("{Enter}#### 넷");
		// ADM-INT-17.2
		expect(briefly(await saveBody(canvasElement, plain)).slice(0, 2)).toEqual([
			["paragraph", "일반 문단"],
			["paragraph", "#### 넷"],
		]);
	},
};

const closing = bodyScene([EMPTY_PARAGRAPH]);

export const CloseAndKeep: Story = {
	name: "ADM-INT-18 슬래시 메뉴는 일치 항목 없이 2글자를 넘겨 입력하거나 Escape를 누르면 닫히고 입력한 글자가 남는다",
	render: closing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(body);
		const lines = () => [...body.querySelectorAll("p")].map((each) => each.textContent);
		await userEvent.keyboard("/zz");
		const held = (await screen.findByText("맞는 블록이 없어요")) !== null;
		await userEvent.keyboard("z");
		await waitFor(() => {
			// ADM-INT-18.1
			expect([held, menuOpen(), lines()]).toEqual([true, false, ["/zzz"]]);
		});
		await userEvent.keyboard("{Enter}/");
		await findMenu();
		pressEscape();
		await waitFor(() => {
			// ADM-INT-18.2
			expect([menuOpen(), lines()]).toEqual([false, ["/zzz", "/"]]);
		});
	},
};

const ADDRESS = "https://www.inkandswitch.com/essay/local-first/";
const addressed = bodyScene([line("p-1", ADDRESS)]);

export const WrittenSlashIsText: Story = {
	name: "ADM-INT-26 이미 적혀 있거나 붙여넣은 주소 끝의 /는 슬래시 메뉴를 열지 않고 글자로 남는다",
	render: addressed.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const lines = () => [...body.querySelectorAll("p")].map((each) => each.textContent);
		const opened: boolean[] = [];
		/** 메뉴가 그려질 때까지 기다렸다가 열렸는지 적는다. */
		const note = async () => {
			await new Promise((resolve) => setTimeout(resolve, 50));
			opened.push(menuOpen());
		};
		await putCaret(body.querySelector("p"));
		for (const key of [" ", "{Backspace}", "{Enter}"]) {
			await userEvent.keyboard(key);
			await note();
		}
		// ADM-INT-26.1
		expect([opened, lines()]).toEqual([
			[false, false, false],
			[ADDRESS, ""],
		]);

		opened.length = 0;
		const copied = new DataTransfer();
		copied.setData("text/plain", ADDRESS);
		clip(body, "paste", copied);
		await note();
		await userEvent.keyboard("{Enter}");
		await note();
		// ADM-INT-26.2
		expect([opened, lines()]).toEqual([
			[false, false],
			[ADDRESS, ADDRESS, ""],
		]);

		await userEvent.keyboard("/");
		// ADM-INT-26.3
		expect(await findMenu()).toBeVisible();
	},
};
