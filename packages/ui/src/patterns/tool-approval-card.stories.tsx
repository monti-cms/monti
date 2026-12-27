import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { BlockGround, expectRaisedOnBlock } from "../stories/block-ground.tsx";
import { DetailItem, DetailList } from "./detail-list.tsx";
import { ToolApprovalCard } from "./tool-approval-card.tsx";

const meta = {
	title: "AI/ToolApprovalCard",
	tags: ["autodocs"],
	component: ToolApprovalCard,
	args: {
		title: "글을 발행할까요?",
		target: "블로그를 다시 만든 이유",
		approveLabel: "승인",
		rejectLabel: "거절",
		status: "pending",
		onApprove: fn(),
		onReject: fn(),
		onOpen: fn(),
		children: (
			<DetailList>
				<DetailItem label="언어">한국어</DetailItem>
			</DetailList>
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

/** 발행하기: 머리 줄은 물음만, 본문은 대상을 굵게 앞세우고 그 아래에 언어 같은 값을 둔다. */
export const Publish: Story = {
	name: "발행하기",
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		const card = canvas.getByRole("region", { name: "글을 발행할까요?" });
		const target = canvas.getByText("블로그를 다시 만든 이유");
		await expect(target.closest("[data-slot=tool-approval-content]")).not.toBeNull();
		await expect(target.compareDocumentPosition(canvas.getByText("언어"))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		await expect(card).toContainElement(target);
		// 버튼 줄 왼쪽은 덧말이 없으면 비어 있다.
		await expect(canvasElement.querySelector("[data-slot=tool-approval-actions]")?.textContent).toBe("거절승인");
		await userEvent.click(canvas.getByRole("button", { name: "보기" }));
		await expect(args.onOpen).toHaveBeenCalledOnce();
		await userEvent.click(canvas.getByRole("button", { name: "승인" }));
		await expect(args.onApprove).toHaveBeenCalledOnce();
	},
};

/** 지우기: 본문에는 대상만, 승인 버튼은 빨간 글자. `보기`는 그 글을 연다. */
export const Trash: Story = {
	name: "휴지통으로",
	args: {
		title: "휴지통으로 보낼까요?",
		target: "임시 메모",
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

/** 답한 뒤: 눈 없이 한 일과 대상이 한 줄로 접히고, 누르면 승인한 내용을 다시 펼친다. `보기`는 접힌 줄에도 남는다. */
export const Approved: Story = {
	name: "승인한 뒤",
	args: { status: "approved", title: "글 발행" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		const row = canvas.getByRole("button", { name: "글 발행 블로그를 다시 만든 이유 승인함" });
		await expect(row).toHaveAttribute("aria-expanded", "false");
		await expect(canvasElement.querySelector('[data-monti-brand="eyes"]')).toBeNull();
		await expect(canvas.queryByRole("button", { name: "승인" })).toBeNull();
		await expect(canvas.getByRole("button", { name: "보기" })).toBeVisible();
		await userEvent.click(row);
		await expect(row).toHaveAttribute("aria-expanded", "true");
		await expect(canvas.getByText("한국어")).toBeVisible();
		// 대상은 본문으로 옮겨 서므로 접힌 줄에는 겹쳐 보이지 않는다.
		const shown = canvas.getAllByText("블로그를 다시 만든 이유").filter((element) => element.offsetParent !== null);
		await expect(shown).toHaveLength(1);
	},
};

export const Rejected: Story = {
	name: "거절한 뒤",
	args: {
		title: "휴지통으로 보내기",
		target: "임시 메모",
		status: "rejected",
		children: undefined,
	},
};

/** 대상도 내용도 없는 일은 펼칠 것이 없어, 답한 뒤 누르지 않는 한 줄로만 남는다. */
export const NothingToExpand: Story = {
	name: "펼칠 것이 없는 일",
	args: {
		title: "데이터 내보내기 실행",
		target: undefined,
		status: "approved",
		children: undefined,
		onOpen: undefined,
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("region", { name: "데이터 내보내기 실행" })).toHaveTextContent("승인함");
		await expect(canvas.queryByRole("button")).toBeNull();
	},
};

/** 긴 대상: 본문에서는 줄을 바꿔 다 보인다. */
export const LongTarget: Story = {
	name: "긴 대상",
	args: { target: "블로그를 다시 만들면서 배운 것들과 다음에 다시 한다면 처음부터 다르게 할 것들을 모두 모은 글" },
	play: async ({ canvas }) => {
		const target = canvas.getByText(/다시 만들면서/);
		await expect(target.getBoundingClientRect().height).toBeGreaterThan(22);
		await expect(target.scrollWidth).toBe(target.clientWidth);
	},
};

/** 한 줄에 다 서지 못하면 대상이 둘째 줄로 내려가, 접힌 채로도 무엇에 답했는지 읽힌다. */
export const LongTargetAnswered: Story = {
	name: "긴 대상 · 승인한 뒤",
	args: { ...LongTarget.args, title: "글 발행", status: "approved" },
	play: async ({ canvas }) => {
		const title = canvas.getByText("글 발행").getBoundingClientRect();
		const target = canvas.getByText(/다시 만들면서/).getBoundingClientRect();
		await expect(target.top).toBeGreaterThanOrEqual(title.bottom);
		await expect(target.left).toBe(title.left);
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
