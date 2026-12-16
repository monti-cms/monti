import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";
import { hitSize, Paper, StateRow } from "../stories/editor-demo.tsx";
import { TableDemo } from "../stories/table-demo.tsx";
import { TableGrip } from "./table-grips.tsx";

const meta = {
	title: "Editor/TableTools",
	parameters: { layout: "padded" },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const TableGripsAndStrips: Story = {
	name: "표 손잡이 · 열 너비 · 더하기 띠",
	render: () => (
		<div className="flex flex-col gap-4">
			<TableDemo />
			<Paper label="상태">
				<div className="flex flex-col gap-4">
					<StateRow label="열 · 행">
						<div className="flex items-center gap-6">
							<TableGrip along="column" label="열 손잡이 예시" />
							<TableGrip along="row" label="행 손잡이 예시" />
						</div>
					</StateRow>
					<StateRow label="다루는 중">
						<div className="flex items-center gap-6">
							<TableGrip active along="column" label="다루는 중인 열 손잡이" />
							<TableGrip active along="row" label="다루는 중인 행 손잡이" />
						</div>
					</StateRow>
				</div>
			</Paper>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const table = canvas.getByRole("table");
		const column = await screen.findByRole("button", { name: "2열 메뉴" });
		const row = screen.getByRole("button", { name: "2행 메뉴" });
		const addColumn = screen.getByRole("button", { name: "열 추가" });
		const addRow = screen.getByRole("button", { name: "행 추가" });
		for (const button of [column, row, addColumn, addRow]) {
			await expect(hitSize(button)).toBeGreaterThanOrEqual(24);
		}

		// 손잡이는 표 바깥에, 그 열의 가운데에 선다.
		const centerX = (el: Element) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
		const cell = canvas.getByRole("cell", { name: "거리" });
		await waitFor(() => expect(Math.abs(centerX(column) - centerX(cell))).toBeLessThanOrEqual(1));
		await expect(column.getBoundingClientRect().bottom).toBeLessThanOrEqual(table.getBoundingClientRect().top);
		await expect(row.getBoundingClientRect().right).toBeLessThanOrEqual(table.getBoundingClientRect().left);

		// 열 경계를 옮기면 양옆 두 열만 너비를 주고받고, 손잡이는 경계를 따라간다.
		const border = screen.getByRole("slider", { name: "1열 너비" });
		await expect(hitSize(border)).toBeGreaterThanOrEqual(24);
		const firstHead = canvas.getByRole("cell", { name: "구간" });
		const widthOf = (el: Element) => el.getBoundingClientRect().width;
		const was = { first: widthOf(firstHead), table: widthOf(table), third: widthOf(canvas.getByText("20분")) };
		border.focus();
		await userEvent.keyboard("{ArrowRight}{ArrowRight}");
		await waitFor(() => expect(Math.abs(widthOf(firstHead) - was.first - 32)).toBeLessThanOrEqual(1));
		await expect(Math.abs(widthOf(canvas.getByText("20분")) - was.third)).toBeLessThanOrEqual(1);
		await expect(widthOf(table)).toBe(was.table);
		await waitFor(() =>
			expect(Math.abs(centerX(border) - firstHead.getBoundingClientRect().right)).toBeLessThanOrEqual(1),
		);
		await waitFor(() => expect(Math.abs(centerX(column) - centerX(cell))).toBeLessThanOrEqual(1));

		await userEvent.click(canvas.getByRole("cell", { name: "걸리는 시간" }));
		const third = await screen.findByRole("button", { name: "3열 메뉴" });
		await userEvent.click(third);
		await waitFor(() => expect(screen.getByRole("menuitem", { name: "왼쪽에 열 추가" })).toBeVisible());
		// 손잡이가 여는 메뉴는 스크롤 칸의 층이 아니라 화면에 서서 잘리지 않는다.
		await expect(screen.getByRole("menu").closest('[data-slot="scroll-area"]')).toBeNull();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

		await userEvent.click(addRow);
		await expect(canvas.getAllByRole("row")).toHaveLength(3);
		await waitFor(() =>
			expect(Math.round(addRow.getBoundingClientRect().top - table.getBoundingClientRect().bottom)).toBe(4),
		);
		await waitFor(() =>
			expect(Math.abs(addColumn.getBoundingClientRect().height - table.getBoundingClientRect().height)).toBeLessThan(1),
		);

		// 손잡이와 띠는 스크롤 칸 안의 층에 서서, 스크롤하는 바로 그 순간에도 표에 붙어 있고 칸 밖에서는 눌리지 않는다.
		const scroller = table.closest('[data-slot="scroll-area-viewport"]') as HTMLElement;
		const layer = scroller.querySelector('[data-slot="scroll-area-layer"]');
		for (const tool of [third, row, addColumn, addRow, border]) await expect(layer).toContainElement(tool);
		const gap = () => table.getBoundingClientRect().top - third.getBoundingClientRect().top;
		const resting = gap();
		const hit = () => {
			const { left, top, width, height } = third.getBoundingClientRect();
			return third.contains(document.elementFromPoint(left + width / 2, top + height / 2));
		};
		await expect(hit()).toBe(true);
		scroller.scrollTop = 60;
		await expect([gap(), hit()]).toEqual([resting, false]);
		scroller.scrollTop = 0;
		await expect([gap(), hit()]).toEqual([resting, true]);
	},
};
