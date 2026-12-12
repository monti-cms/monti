import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { InlineDiff } from "./inline-diff.tsx";

const meta = {
	title: "Patterns/InlineDiff",
	tags: ["autodocs"],
	component: InlineDiff,
	args: {
		label: "요약",
		before:
			"관리 화면에서 API 키를 넣는 길을 차근차근 안내한다.\n키는 처음 만들 때 한 번만 보인다.\n잃어버리면 새로 만든다.",
		after: "관리 화면에서 API 키를 넣는 길을 안내한다.\n키는 처음 만들 때 한 번만 보인다.",
		status: "pending",
		onApply: fn(),
		onReject: fn(),
	},
	argTypes: { status: { control: "inline-radio", options: ["pending", "applied", "rejected"] } },
	decorators: [
		(Story) => (
			<div className="w-96">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof InlineDiff>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "적용" }));
		await expect(args.onApply).toHaveBeenCalledOnce();
	},
};

export const Conflict: Story = { name: "충돌", args: { conflictMessage: "그사이 이 칸을 직접 고쳤어요" } };
export const Applied: Story = { name: "적용함", args: { status: "applied" } };
export const Rejected: Story = { name: "거절함", args: { status: "rejected" } };
