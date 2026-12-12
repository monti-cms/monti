import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { CodeBlock, CodeBlockContent, CodeBlockLine } from "./code-block.tsx";
import { ToolApprovalCard } from "./tool-approval-card.tsx";

const meta = {
	title: "Patterns/ToolApprovalCard",
	tags: ["autodocs"],
	component: ToolApprovalCard,
	args: {
		status: "pending",
		onApprove: fn(),
		onReject: fn(),
		items: [
			{
				id: "t1",
				title: "«API 키 넣기» 요약 바꾸기",
				summary: "entries_update · 요약",
				detail: (
					<CodeBlock size="sm">
						<CodeBlockContent wrap>
							<CodeBlockLine variant="removed">관리 화면에서 API 키를 넣는 길을 차근차근 안내한다.</CodeBlockLine>
							<CodeBlockLine variant="added">관리 화면에서 API 키를 넣는 길을 안내한다.</CodeBlockLine>
						</CodeBlockContent>
					</CodeBlock>
				),
			},
		],
	},
	argTypes: {
		status: { control: "inline-radio", options: ["pending", "approved", "rejected"] },
		items: { control: false },
	},
	decorators: [
		(Story) => (
			<div className="w-88">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof ToolApprovalCard>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Single: Story = {
	name: "1건",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "승인" }));
		await expect(args.onApprove).toHaveBeenCalledWith(["t1"]);
	},
};

export const Many: Story = {
	name: "여러 건",
	args: {
		items: [
			{ id: "t1", title: "«API 키 넣기» 요약 바꾸기", summary: "entries_update · 요약" },
			{ id: "t2", title: "«표 넣기»에 태그 «보안» 더하기", summary: "entries_update · 태그" },
			{ id: "t3", title: "«각주 달기» 발행", summary: "entries_publish" },
		],
	},
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("checkbox", { name: "«각주 달기» 발행 고르기" }));
		await userEvent.click(canvas.getByRole("button", { name: "선택 승인 (2)" }));
		await expect(args.onApprove).toHaveBeenCalledWith(["t1", "t2"]);
	},
};

export const Approved: Story = { name: "승인함", args: { status: "approved" } };
export const Rejected: Story = { name: "거절함", args: { status: "rejected" } };
