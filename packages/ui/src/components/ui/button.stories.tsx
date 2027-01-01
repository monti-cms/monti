import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ellipsis, Plus } from "lucide-react";
import { expect, fn } from "storybook/test";
import { Icon } from "../../primitives/icon.tsx";
import { Button } from "./button.tsx";

const meta = {
	title: "Components/Actions/Button",
	component: Button,
	args: { children: "저장", variant: "secondary", size: "md", onClick: fn() },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		await expect(args.onClick).toHaveBeenCalledOnce();
	},
};

export const Variants: Story = {
	name: "종류",
	render: (args) => (
		<div className="flex flex-wrap items-center gap-2.5">
			<Button {...args} variant="brand">
				발행하기
			</Button>
			<Button {...args} variant="primary">
				승인
			</Button>
			<Button {...args} variant="secondary">
				미리보기
			</Button>
			<Button {...args} variant="quiet">
				거절
			</Button>
			<Button {...args} variant="danger">
				휴지통으로
			</Button>
		</div>
	),
};

export const Sizes: Story = {
	name: "크기",
	render: (args) => (
		<div className="flex flex-wrap items-center gap-2.5">
			<Button {...args} variant="primary" size="md">
				발행하기
			</Button>
			<Button {...args} variant="primary" size="sm">
				수락
			</Button>
			<Button {...args} variant="primary" size="xs">
				추가
			</Button>
			<Button {...args} variant="quiet" size="2xs">
				더하기
			</Button>
			<Button {...args} variant="quiet" size="2xs" iconOnly aria-label="더 보기">
				<Icon icon={Ellipsis} />
			</Button>
		</div>
	),
	play: async ({ canvas }) => {
		// 높이는 넷: md 32 · sm 28 · xs 24 · 2xs 20.
		const heights = ["발행하기", "수락", "추가", "더하기"].map(
			(name) => canvas.getByRole("button", { name }).getBoundingClientRect().height,
		);
		await expect(heights).toEqual([32, 28, 24, 20]);
		// 2xs는 20px로 보이지만 누르는 곳(`::after`)은 24px까지 닿는다. 아이콘만 있으면 사방으로 닿는다.
		const text = canvas.getByRole("button", { name: "더하기" });
		await expect(Number.parseFloat(getComputedStyle(text, "::after").height)).toBeGreaterThanOrEqual(24);
		const icon = canvas.getByRole("button", { name: "더 보기" });
		await expect(icon.getBoundingClientRect().width).toBe(20);
		await expect(Number.parseFloat(getComputedStyle(icon, "::after").width)).toBeGreaterThanOrEqual(24);
		await expect(Number.parseFloat(getComputedStyle(icon, "::after").height)).toBeGreaterThanOrEqual(24);
	},
};

export const States: Story = {
	name: "상태",
	render: (args) => (
		<div className="flex flex-wrap items-center gap-2.5">
			<Button {...args} variant="primary" disabled>
				발행하기
			</Button>
			<Button {...args} disabled>
				저장
			</Button>
			<Button {...args} variant="primary" loading>
				저장 중
			</Button>
			<Button {...args} variant="quiet">
				<Icon icon={Plus} />
				언어
			</Button>
			<Button {...args} variant="quiet" iconOnly aria-label="더보기">
				<Icon icon={Ellipsis} />
			</Button>
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "저장 중" })).toBeDisabled();
		await expect(canvas.getByRole("button", { name: "저장 중" })).toHaveAttribute("aria-busy", "true");
	},
};

export const AlignStart: Story = {
	name: "글자를 왼쪽 끝에 맞추기",
	render: (args) => (
		<div className="flex flex-col items-start gap-2 ps-5">
			<span className="text-ink-soft text-type-label">태그</span>
			<Button {...args} variant="quiet" size="sm" alignStart>
				추가
			</Button>
		</div>
	),
	play: async ({ canvas }) => {
		const startOf = (text: string) => {
			const range = document.createRange();
			range.selectNodeContents(canvas.getByText(text));
			return range.getBoundingClientRect().left;
		};
		await expect(Math.abs(startOf("추가") - startOf("태그"))).toBeLessThanOrEqual(1);
	},
};
