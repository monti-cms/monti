import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import {
	bodyScene,
	caretIn,
	EditorHarness,
	EMPTY_PARAGRAPH,
	findBody,
	focusReturns,
	line,
	menuClosed,
	press,
	putCaret,
	saveBody,
	slash,
} from "./story-harness.tsx";
import { resizeCancellationWitness } from "./story-resize.ts";

// 본문 표(docs/acceptance/admin/pages/editor/blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Table",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

/** 글이 든 칸들로 만든 표. */
function tableOf(rows: string[][], attrs: Record<string, unknown> = {}): Block {
	const cells = rows.map((row) => row.map((text) => [{ type: "text" as const, text }]));
	return { id: "t-1", type: "table", attrs: { ...attrs, rows: cells } };
}

const rowsOf = (blocks: readonly Block[]) =>
	blocks.find((block) => block.type === "table")?.attrs?.rows as { type: string; text?: string }[][][] | undefined;

/** 저장된 표의 칸을 글로 편다. 줄바꿈은 `⏎`다. */
const textOf = (blocks: readonly Block[]) =>
	rowsOf(blocks)?.map((row) => row.map((cell) => cell.map((inline) => inline.text ?? "⏎").join("")));

const chooseItem = async (name: string) => userEvent.click(await screen.findByRole("menuitem", { name }));

const inserting = bodyScene([EMPTY_PARAGRAPH]);

export const InsertAndGrow: Story = {
	name: "ADM-BLK-10 슬래시 메뉴로 표를 넣고 추가 띠로 행과 열을 늘려 저장한다",
	render: inserting.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(body);
		await slash("표");
		const tools = ["1열 메뉴", "1행 메뉴", "행 추가", "열 추가"];
		for (const name of tools) await screen.findByRole("button", { name });
		// ADM-BLK-10.1
		expect(caretIn("td")).toBe(body.querySelector("td"));
		await userEvent.keyboard("항목");
		await press("행 추가");
		await press("열 추가");
		const blocks = await saveBody(canvasElement, inserting);
		const table = blocks.find((block) => block.type === "table");
		// ADM-BLK-10.2
		expect([table?.attrs?.header, textOf(blocks)]).toEqual([
			true,
			[
				["항목", "", ""],
				["", "", ""],
				["", "", ""],
			],
		]);
	},
};

const threeByThree = bodyScene([
	tableOf([
		["r1c1", "r1c2", "r1c3"],
		["r2c1", "r2c2", "r2c3"],
		["r3c1", "r3c2", "r3c3"],
	]),
	EMPTY_PARAGRAPH,
]);

export const RemoveRowAndColumn: Story = {
	name: "ADM-BLK-11 표의 행·열 그립 메뉴로 지정한 행과 열을 지우고 셀 안 줄바꿈을 입력한다",
	render: threeByThree.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("tr:nth-child(2) > td:nth-child(2)"));
		await userEvent.keyboard("{Enter}아래");
		const broken = await saveBody(canvasElement, threeByThree);
		// ADM-BLK-11.2
		expect(rowsOf(broken)?.[1]?.[1]).toEqual([
			{ type: "text", text: "r2c2" },
			{ type: "hardBreak" },
			{ type: "text", text: "아래" },
		]);
		await press("2행 메뉴");
		await chooseItem("행 지우기");
		await press("2열 메뉴");
		await chooseItem("열 지우기");
		// ADM-BLK-11.1
		expect(textOf(await saveBody(canvasElement, threeByThree))).toEqual([
			["r1c1", "r1c3"],
			["r3c1", "r3c3"],
		]);
	},
};

const withHeader = bodyScene([
	tableOf(
		[
			["구간", "거리"],
			["둑길", "2km"],
		],
		{ header: true },
	),
	EMPTY_PARAGRAPH,
]);

export const HeaderAndWidths: Story = {
	name: "ADM-BLK-12 표 블록 핸들 메뉴로 머리글 행을 전환하고 열 경계 조절로 열 폭 비율을 저장한다",
	render: withHeader.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("td"));
		await press("표 메뉴");
		await userEvent.click(await screen.findByRole("menuitemcheckbox", { name: "머리글 행" }));
		await focusReturns(body);
		const border = await screen.findByRole("slider", { name: "1열 너비" });
		border.focus();
		await userEvent.keyboard("{ArrowRight}{ArrowRight}");
		const attrs = (await saveBody(canvasElement, withHeader)).find((block) => block.type === "table")?.attrs;
		// ADM-BLK-12.1
		expect(Object.keys(attrs ?? {}).toSorted()).toEqual(["colWidths", "rows"]);
		const [first = 0, second = 0] = (attrs?.colWidths ?? []) as number[];
		// ADM-BLK-12.2
		expect([first > second, second > 0, Math.round((first + second) * 10) / 10]).toEqual([true, true, 100]);
	},
};

const oneCell = bodyScene([tableOf([["하나"]]), EMPTY_PARAGRAPH]);

export const LastRowAndColumn: Story = {
	name: "ADM-BLK-23 행이나 열이 하나만 남은 표에서는 지우기 메뉴 항목을 표시하지 않는다",
	render: oneCell.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("td"));
		const itemsOf = async (grip: string) => {
			await press(grip);
			const items = (await screen.findAllByRole("menuitem")).map((item) => item.textContent);
			await userEvent.keyboard("{Escape}");
			await waitFor(() => {
				if (screen.queryByRole("menuitem")) throw new Error("메뉴가 아직 열려 있다");
			});
			return items;
		};
		const row = await itemsOf("1행 메뉴");
		const column = await itemsOf("1열 메뉴");
		// ADM-BLK-23.1
		expect([row, column]).toEqual([
			["위에 행 추가", "아래에 행 추가"],
			["왼쪽에 열 추가", "오른쪽에 열 추가"],
		]);
	},
};

const twoByTwo = bodyScene([
	tableOf([
		["가", "나"],
		["다", "라"],
	]),
	EMPTY_PARAGRAPH,
]);

/** 보이는 열 손잡이의 열 번호와 [손잡이 가운데 x − 그 열 첫 칸 가운데 x]. */
function columnGripGap(table: HTMLTableElement): [string, number] {
	// 메뉴가 닫히는 동안에는 바깥이 접근성 트리에서 숨으므로 DOM에서 찾는다.
	const button = document.querySelector('[data-place="table-above"] [aria-label$="열 메뉴"]');
	const column = Number.parseInt(button?.getAttribute("aria-label") ?? "", 10);
	const grip = button?.closest('[data-slot="anchored"]')?.getBoundingClientRect();
	const cell = table.rows[0]?.cells[column - 1]?.getBoundingClientRect();
	if (!grip || !cell) return [`${column}열`, Number.NaN];
	return [`${column}열`, Math.abs(grip.left + grip.width / 2 - (cell.left + cell.width / 2))];
}

export const ColumnGripFollowsNewColumn: Story = {
	name: "회귀: 표에 열을 더하면 열 손잡이가 바로 새 열 위로 옮긴다",
	render: twoByTwo.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const table = body.querySelector("table") as HTMLTableElement;
		const twoFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		const near = ([column, gap]: [string, number]) => [column, gap <= 1];
		await putCaret(within(table).getByText("나"));

		await press("2열 메뉴");
		await chooseItem("오른쪽에 열 추가");
		await twoFrames();
		expect(near(columnGripGap(table))).toEqual(["2열", true]);
		await menuClosed();

		await press("2열 메뉴");
		await chooseItem("왼쪽에 열 추가");
		await twoFrames();
		expect(near(columnGripGap(table))).toEqual(["3열", true]);
	},
};

const resizeTableCancel = bodyScene([
	tableOf([
		["가", "나"],
		["다", "라"],
	]),
	line("p-1", "아래 글"),
]);

export const CancelResizeTable: Story = {
	name: "ADM-BLK-37 표 열 너비 조절을 취소하면 원래 너비와 글이 그대로 남는다",
	render: resizeTableCancel.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(within(body).getByText("가"));
		const grip = await screen.findByRole("slider", { name: "1열 너비" });
		const table = within(body).getByRole("table") as HTMLTableElement;
		const widths = () => Array.from(table.rows[0].cells, (cell) => Math.round(cell.getBoundingClientRect().width));
		const { sizes, edits } = await resizeCancellationWitness(
			canvasElement,
			body,
			grip,
			50,
			widths,
			resizeTableCancel,
			async () => {
				const outside = within(body).getByText("아래 글");
				await putCaret(outside);
				await userEvent.hover(outside);
			},
			async () => {
				await userEvent.click(within(body).getByText("가"));
				await screen.findByRole("slider", { name: "1열 너비" });
			},
		);
		// ADM-BLK-37.1
		expect(sizes.observed).toEqual(sizes.expected);
		// ADM-BLK-37.2
		expect(edits.observed).toEqual(edits.expected);
	},
};
