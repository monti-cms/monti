import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText } from "lucide-react";
import { expect } from "storybook/test";
import { Icon } from "./icon.tsx";
import { Thumbnail } from "./thumbnail.tsx";

const meta = {
	title: "Components/Display/Thumbnail",
	component: Thumbnail,
	args: { children: <Icon icon={FileText} size="sm" /> },
} satisfies Meta<typeof Thumbnail>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Row: Story = {
	name: "표 줄 · 28px",
	play: async ({ canvasElement }) => {
		const frame = canvasElement.querySelector<HTMLElement>('[data-slot="thumbnail"]');
		await expect([frame?.offsetWidth, frame?.offsetHeight]).toEqual([28, 28]);
	},
};

export const Preview: Story = {
	name: "미리보기 · 감싼 칸을 채운다",
	render: () => (
		<div className="h-44 w-80">
			<Thumbnail size="preview">
				<Icon icon={FileText} size="lg" />
			</Thumbnail>
		</div>
	),
	play: async ({ canvasElement }) => {
		const frame = canvasElement.querySelector<HTMLElement>('[data-slot="thumbnail"]');
		await expect([frame?.offsetWidth, frame?.offsetHeight]).toEqual([320, 176]);
	},
};
