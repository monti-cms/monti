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
			options: ["idle", "thinking", "writing", "waiting", "blocked", "suggestion", "accept", "published"],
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

export const Waiting: Story = { name: "승인 기다림", args: { state: "waiting", badgeCount: 2 } };
export const Thinking: Story = { name: "생각하는 중", args: { state: "thinking" } };

export const WithTooltip: Story = {
	name: "말풍선과 함께",
	render: (args) => (
		<Tooltip label="Monti AI · ⌘J">
			<MontiPet {...args} />
		</Tooltip>
	),
};
