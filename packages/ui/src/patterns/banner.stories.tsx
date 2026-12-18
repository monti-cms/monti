import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Banner } from "./banner.tsx";

const meta = {
	title: "Components/Feedback/Banner",
	component: Banner,
	args: { children: "저장하지 않은 변경이 있어요" },
} satisfies Meta<typeof Banner>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Info: Story = {
	name: "안내",
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("status")).toHaveTextContent("저장하지 않은 변경이 있어요");
	},
};

export const ErrorTone: Story = {
	name: "오류",
	args: { tone: "error", children: "저장하지 못했어요" },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("alert")).toHaveTextContent("저장하지 못했어요");
	},
};
