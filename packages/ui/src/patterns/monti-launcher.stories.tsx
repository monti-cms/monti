import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { MontiLauncher } from "./monti-launcher.tsx";
import { Tooltip } from "./tooltip.tsx";

const meta = {
	title: "Patterns/MontiLauncher",
	tags: ["autodocs"],
	component: MontiLauncher,
	args: { state: "idle", active: false, size: "md", onClick: fn() },
	argTypes: {
		state: {
			control: "select",
			options: ["idle", "working", "result", "done", "problem"],
		},
		badgeCount: { control: { type: "number", min: 0 } },
		size: { control: "inline-radio", options: ["sm", "md", "lg"] },
	},
} satisfies Meta<typeof MontiLauncher>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본(눈 알약)",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Monti AI 열기" }));
		await expect(args.onClick).toHaveBeenCalledOnce();
	},
};

export const Sizes: Story = {
	name: "크기",
	render: (args) => (
		<div className="flex items-center gap-3">
			<MontiLauncher {...args} size="sm" />
			<MontiLauncher {...args} size="md" />
			<MontiLauncher {...args} size="lg" />
		</div>
	),
};

export const WithTooltip: Story = {
	name: "말풍선과 함께",
	args: { size: "lg" },
	render: (args) => (
		<Tooltip label="Monti AI · ⌘J">
			<MontiLauncher {...args} />
		</Tooltip>
	),
};

export const Result: Story = { name: "결과 도착", args: { state: "result", badgeCount: 2 } };
export const Working: Story = { name: "작업 중", args: { active: true, state: "working" } };
export const Labelled: Story = { name: "글자와 단축키", args: { label: "Monti", shortcut: ["⌘", "J"] } };
export const Dock: Story = { name: "하단 유틸 바", args: { placement: "dock", badgeCount: 3 } };
