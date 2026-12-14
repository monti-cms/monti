import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ellipsis, Plus } from "lucide-react";
import { expect, fn } from "storybook/test";
import { Icon } from "../../primitives/icon.tsx";
import { Button } from "./button.tsx";

const meta = {
	title: "Components/Button",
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
				버리기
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
			<Button {...args} variant="primary" size="lg">
				저장하고 적용
			</Button>
			<Button {...args} variant="primary" size="md">
				발행하기
			</Button>
			<Button {...args} variant="primary" size="sm">
				받기
			</Button>
			<Button {...args} variant="primary" size="xs">
				추가
			</Button>
		</div>
	),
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
