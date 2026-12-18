import type { Meta, StoryObj } from "@storybook/react-vite";
import { StatusDot } from "./status-dot.tsx";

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
