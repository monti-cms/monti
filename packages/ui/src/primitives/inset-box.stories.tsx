import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { InsetBox } from "./inset-box.tsx";

const meta = {
	title: "Components/Layout/InsetBox",
	component: InsetBox,
	args: {
		children: (
			<>
				<span className="font-semibold text-ink-soft text-type-caption">원문 · 한국어</span>
				<span className="text-ink text-type-body">봄 신상품 안내</span>
			</>
		),
	},
	render: (args) => (
		<div className="w-80">
			<InsetBox {...args} />
		</div>
	),
} satisfies Meta<typeof InsetBox>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "읽기 전용 요약 상자",
	play: async ({ canvas }) => {
		await expect(canvas.getByText("봄 신상품 안내")).toBeVisible();
	},
};
