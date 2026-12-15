import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { ToolApprovalCard } from "./tool-approval-card.tsx";

const meta = {
	title: "Patterns/ToolApprovalCard",
	tags: ["autodocs"],
	component: ToolApprovalCard,
	args: {
		title: "글 3편을 발행할까요?",
		approveLabel: "승인",
		rejectLabel: "거절",
		status: "pending",
		onApprove: fn(),
		onReject: fn(),
		onOpen: fn(),
		children: <p className="m-0 text-type-body">API 키 넣기, 각주 달기, 블로그를 다시 만든 이유</p>,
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

/** 발행하기: 무엇을 할지 묻고, 대상이 여럿이면 내용 칸에 적는다. */
export const Publish: Story = {
	name: "발행하기",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "보기" }));
		await expect(args.onOpen).toHaveBeenCalledOnce();
		await userEvent.click(canvas.getByRole("button", { name: "승인" }));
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

/** 답한 뒤: 눈 없이 한 줄로 접히고, 누르면 승인한 내용을 다시 펼친다. `보기`는 접힌 줄에도 남는다. */
export const Approved: Story = {
	name: "승인한 뒤",
	args: { status: "approved" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		const row = canvas.getByRole("button", { name: /글 3편을 발행할까요/ });
		await expect(row).toHaveAttribute("aria-expanded", "false");
		await expect(canvasElement.querySelector('[data-monti-brand="eyes"]')).toBeNull();
		await expect(canvas.queryByRole("button", { name: "승인" })).toBeNull();
		await expect(canvas.getByRole("button", { name: "보기" })).toBeVisible();
		await userEvent.click(row);
		await expect(row).toHaveAttribute("aria-expanded", "true");
		await expect(canvas.getByText(/각주 달기/)).toBeVisible();
	},
};

export const Rejected: Story = {
	name: "거절한 뒤",
	args: {
		title: "휴지통으로 보낼까요?",
		target: "임시 메모",
		aside: "문서 · 3주 전 수정",
		status: "rejected",
		children: undefined,
	},
};
