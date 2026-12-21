import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText } from "lucide-react";
import { expect } from "storybook/test";
import { DragPreview, FileDropOverlay } from "./drag-feedback.tsx";

const meta = {
	title: "Components/Feedback/DragPreview",
	component: DragPreview,
	args: { icon: FileText, label: "봄 신상품 안내", count: 1 },
} satisfies Meta<typeof DragPreview>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Single: Story = {
	name: "하나 끌기",
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector('[data-slot="count-badge"]')).toBeNull();
	},
};

export const Many: Story = {
	name: "여럿 끌기 · 개수 알약",
	args: { count: 3 },
	play: async ({ canvas }) => {
		await expect(canvas.getByText("3")).toHaveAttribute("data-tone", "primary");
	},
};

export const DropOverlay: Story = {
	name: "파일 놓기 안내",
	render: () => (
		<div className="relative h-60 w-120">
			<FileDropOverlay label="여기에 놓아 올리기" />
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByText("여기에 놓아 올리기")).toBeVisible();
	},
};
