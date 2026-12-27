import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { BlockGround, expectRaisedOnBlock } from "../stories/block-ground.tsx";
import { ToolApprovalCard } from "./tool-approval-card.tsx";

const meta = {
	title: "AI/ToolApprovalCard",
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

/** 답을 보내는 중: 두 버튼이 모두 잠겨 두 번 답하거나 반대로 답할 수 없다. */
export const Submitting: Story = {
	name: "답을 보내는 중",
	args: { disabled: true },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "승인" })).toBeDisabled();
		await expect(canvas.getByRole("button", { name: "거절" })).toBeDisabled();
	},
};

/** 여러 요청을 함께 답할 때: 고른 답이 표시된 채 나머지를 기다리고, 보내기 전에는 바꿀 수 있다. */
export const Chosen: Story = {
	name: "골라 둔 답",
	args: { choice: "rejected", aside: "남은 요청에도 답하면 보내요" },
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.getByRole("button", { name: "거절" })).toHaveAttribute("aria-pressed", "true");
		await expect(canvas.getByRole("button", { name: "승인" })).toHaveAttribute("aria-pressed", "false");
		await userEvent.click(canvas.getByRole("button", { name: "승인" }));
		await expect(args.onApprove).toHaveBeenCalledOnce();
	},
};

/** 흰 판(에이전트 페이지) 위: 테두리 없이 한 단계 다른 채운 면으로 서고, 가는 줄과 고른 버튼은 그보다 한 단계 더 짙다. */
export const OnBlock: Story = {
	name: "흰 판 위",
	args: { choice: "rejected" },
	globals: { theme: "light" },
	decorators: [
		(Story) => (
			<BlockGround>
				<Story />
			</BlockGround>
		),
	],
	play: ({ canvasElement }) =>
		expectRaisedOnBlock(canvasElement, "[data-slot=tool-approval]", {
			fills: ["[aria-pressed=true]"],
			lines: ["[data-slot=tool-approval-content]", "[data-slot=tool-approval-actions]"],
		}),
};

export const OnBlockDark: Story = { ...OnBlock, name: "흰 판 위 · 어둡게", globals: { theme: "dark" } };
