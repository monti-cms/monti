import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { StatusDot, StatusLine } from "./status-dot.tsx";

const meta = {
	title: "Components/Display/StatusDot",
	component: StatusDot,
	args: { status: "changed" },
} satisfies Meta<typeof StatusDot>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Statuses: Story = {
	name: "상태",
	render: () => (
		<div className="flex items-center gap-4">
			<StatusDot status="draft" />
			<StatusDot status="changed" />
			<StatusDot status="published" />
			<StatusDot status="untranslated" />
		</div>
	),
};

export const WithNote: Story = {
	name: "덧붙인 말 · 표 칸과 카드 줄",
	render: () => (
		<div className="flex flex-col items-start gap-4">
			<StatusDot status="published" note="원문 바뀜" />
			<StatusLine status="published" note="원문 바뀜" />
			<StatusLine status="draft" />
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getAllByText("원문 바뀜")).toHaveLength(2);
		await expect(canvas.getAllByText("·")).toHaveLength(2);
	},
};
