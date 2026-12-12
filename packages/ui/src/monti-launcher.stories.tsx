import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { MontiLauncher } from "./monti-launcher.tsx";

const meta = {
	tags: ["autodocs"],
	component: MontiLauncher,
	args: { state: "idle", label: "Monti", shortcut: ["⌘", "J"], active: false, size: "md", onClick: fn() },
	argTypes: {
		state: {
			control: "select",
			options: ["idle", "thinking", "writing", "waiting", "blocked", "suggestion", "accept", "published"],
		},
		badgeCount: { control: { type: "number", min: 0 } },
		size: { control: "inline-radio", options: ["sm", "md"] },
	},
} satisfies Meta<typeof MontiLauncher>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: /Monti/ }));
		await expect(args.onClick).toHaveBeenCalledOnce();
	},
};

export const EyesOnly: Story = { name: "눈만", args: { label: undefined, shortcut: undefined } };
export const Waiting: Story = { name: "승인 기다림", args: { state: "waiting", badgeCount: 2 } };
export const Open: Story = { name: "패널 열림", args: { active: true, state: "thinking" } };
