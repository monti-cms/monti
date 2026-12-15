import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { DemoBulkActions } from "../stories/demo.tsx";
import { BulkActionBar } from "./bulk-action-bar.tsx";

const meta = {
	title: "Components/Actions/BulkActionBar",
	component: BulkActionBar,
	args: { count: 3, onClear: fn(), children: <DemoBulkActions /> },
} satisfies Meta<typeof BulkActionBar>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.getByRole("toolbar", { name: "일괄 작업" })).toHaveTextContent("3개 선택");
		await userEvent.click(canvas.getByRole("button", { name: "선택 해제" }));
		await expect(args.onClear).toHaveBeenCalledOnce();
	},
};

export const Nothing: Story = {
	name: "고른 것 없음",
	args: { count: 0 },
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole("toolbar")).toBeNull();
	},
};
