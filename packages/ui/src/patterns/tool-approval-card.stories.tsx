import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { ToolApprovalCard, ToolApprovalDiff } from "./tool-approval-card.tsx";

const meta = {
	title: "Patterns/ToolApprovalCard",
	tags: ["autodocs"],
	component: ToolApprovalCard,
	args: {
		title: "요약 다듬기",
		approveLabel: "받기",
		rejectLabel: "버리기",
		approvedLabel: "받음",
		rejectedLabel: "버림",
		status: "pending",
		onApprove: fn(),
		onReject: fn(),
		onOpen: fn(),
		children: (
			<ToolApprovalDiff
				before="API 키는 설정 화면에서 만들어요. 만든 키는 한 번만 보여요. 키를 잃어버리면 새로 만들어야 해요."
				after="API 키는 설정 화면에서 만들고, 한 번만 보여요. 잃어버리면 새로 만들어요."
			/>
		),
	},
	argTypes: {
		status: { control: "inline-radio", options: ["pending", "approved", "rejected"] },
		children: { control: false },
		aside: { control: false },
		onOpen: { control: false },
	},
	decorators: [
		(Story) => (
			<div className="w-80">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof ToolApprovalCard>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 본문 고치기: 고친 글이 위에 크게, 고치기 전 글이 아래에 지운 줄로 선다. */
export const Edit: Story = {
	name: "본문 고치기",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "보기" }));
		await expect(args.onOpen).toHaveBeenCalledOnce();
		await userEvent.click(canvas.getByRole("button", { name: "받기" }));
		await expect(args.onApprove).toHaveBeenCalledOnce();
	},
};

/** 지우기: 내용 칸 없이 대상 이름과 덧말만, 승인 버튼은 빨간 글자. `보기`는 그 글을 연다. */
export const Trash: Story = {
	name: "휴지통으로",
	args: {
		title: "휴지통으로 보낼까요?",
		target: "임시 메모",
		aside: "문서 · 3주 전 수정",
		approveLabel: "휴지통으로",
		rejectLabel: "거절",
		danger: true,
		children: undefined,
	},
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "거절" }));
		await expect(args.onReject).toHaveBeenCalledOnce();
	},
};

/** 답한 뒤: 눈 없이 한 줄로 접히고, 누르면 받은 내용을 다시 펼친다. `보기`는 접힌 줄에도 남는다. */
export const Approved: Story = {
	name: "받은 뒤",
	args: { status: "approved" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		const row = canvas.getByRole("button", { name: /요약 다듬기/ });
		await expect(row).toHaveAttribute("aria-expanded", "false");
		await expect(canvasElement.querySelector('[data-monti-brand="eyes"]')).toBeNull();
		await expect(canvas.queryByRole("button", { name: "받기" })).toBeNull();
		await expect(canvas.getByRole("button", { name: "보기" })).toBeVisible();
		await userEvent.click(row);
		await expect(row).toHaveAttribute("aria-expanded", "true");
		await expect(canvas.getByText(/한 번만 보여요\. 잃어버리면/)).toBeVisible();
	},
};

export const Rejected: Story = {
	name: "거절한 뒤",
	args: {
		title: "휴지통으로 보낼까요?",
		target: "임시 메모",
		aside: "문서 · 3주 전 수정",
		status: "rejected",
		rejectedLabel: "거절함",
		children: undefined,
	},
};
