import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { LocaleBadge } from "./locale-badge.tsx";

const meta = {
	title: "Components/Display/LocaleBadge",
	component: LocaleBadge,
	args: { code: "ko" },
} satisfies Meta<typeof LocaleBadge>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 번역이 없는 글 제목 옆의 원문 언어. */
export const Default: Story = {
	name: "기본",
	play: async ({ canvas }) => {
		await expect(canvas.getByText("KO")).toBeVisible();
	},
};
