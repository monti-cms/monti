import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { LocaleBadge } from "./locale-badge.tsx";

const meta = {
	title: "Patterns/LocaleBadge",
	component: LocaleBadge,
	args: { locales: [{ code: "KO" }, { code: "EN" }] },
} satisfies Meta<typeof LocaleBadge>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Changed: Story = {
	name: "고친 언어",
	args: {
		locales: [{ code: "KO", status: "changed" }, { code: "DE", status: "changed" }, { code: "JA" }],
	},
	play: async ({ canvas }) => {
		await expect(canvas.getAllByText("바뀜")).toHaveLength(2);
	},
};

export const Overflow: Story = {
	name: "넘치는 언어",
	args: { locales: [{ code: "KO" }, { code: "EN" }, { code: "JA" }, { code: "DE" }, { code: "FR" }] },
	play: async ({ canvas }) => {
		await expect(canvas.getByText("+2")).toBeVisible();
	},
};
