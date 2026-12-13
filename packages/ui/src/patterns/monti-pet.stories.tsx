import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { MontiPet } from "./monti-pet.tsx";
import { Tooltip } from "./tooltip.tsx";

const meta = {
	title: "Patterns/MontiPet",
	tags: ["autodocs"],
	component: MontiPet,
	args: { state: "idle", onClick: fn() },
	argTypes: {
		state: {
			control: "select",
			options: ["idle", "working", "result", "done", "problem"],
		},
		badgeCount: { control: { type: "number", min: 0 } },
	},
} satisfies Meta<typeof MontiPet>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Monti AI 열기" }));
		await expect(args.onClick).toHaveBeenCalledOnce();
	},
};

export const Result: Story = { name: "결과 도착", args: { state: "result", badgeCount: 2 } };
export const Working: Story = { name: "작업 중", args: { state: "working" } };

export const WithTooltip: Story = {
	name: "말풍선과 함께",
	render: (args) => (
		<Tooltip label="Monti AI · ⌘J">
			<MontiPet {...args} />
		</Tooltip>
	),
};
