import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check } from "lucide-react";
import { expect } from "storybook/test";
import { Icon } from "../foundation.ts";
import { Toast } from "./toast.tsx";

const meta = {
	title: "Components/Feedback/Toast",
	component: Toast,
	args: { children: "저장했어요" },
} satisfies Meta<typeof Toast>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("status")).toHaveTextContent("저장했어요");
	},
};

export const WithIcon: Story = {
	name: "아이콘과 함께",
	args: {
		children: (
			<>
				<Icon icon={Check} />
				3편을 발행했어요
			</>
		),
	},
};
