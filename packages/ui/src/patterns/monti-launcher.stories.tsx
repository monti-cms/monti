import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { MontiLauncher } from "./monti-launcher.tsx";

const meta = {
	title: "Patterns/MontiLauncher",
	tags: ["autodocs"],
	component: MontiLauncher,
	decorators: [
		(Story) => (
			<div className="flex h-10 items-center bg-frame px-2">
				<Story />
			</div>
		),
	],
	args: { state: "idle", active: false, onClick: fn() },
	argTypes: {
		state: {
			control: "select",
			options: ["idle", "working", "result", "done", "problem"],
		},
		badgeCount: { control: { type: "number", min: 0 } },
	},
} satisfies Meta<typeof MontiLauncher>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Monti" }));
		await expect(args.onClick).toHaveBeenCalledOnce();
	},
};

export const Result: Story = {
	name: "확인 대기",
	args: { state: "result", badgeCount: 2 },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: /^Monti 2 ?건 확인 대기$/ })).toBeVisible();
	},
};

export const Open: Story = { name: "창 열림", args: { active: true, state: "working" } };
