import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown } from "lucide-react";
import { Button, Icon, MontiMotion } from "../foundation.ts";
import { EmptyState } from "./empty-state.tsx";

const meta = {
	title: "Patterns/EmptyState",
	component: EmptyState,
	args: {
		illustration: <MontiMotion state="empty" size="xl" />,
		ground: false,
		title: "글이 없어요",
		description: "새 글을 쓰면 여기에 모여요.",
		action: (
			<>
				<Button variant="brand">새 글</Button>
				<Button variant="secondary">
					템플릿으로 시작하기
					<Icon icon={ChevronDown} size="sm" />
				</Button>
			</>
		),
	},
} satisfies Meta<typeof EmptyState>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const ProblemMascot: Story = {
	name: "오류 화면",
	args: {
		illustration: <MontiMotion state="problem" size="xl" />,
		ground: true,
		title: "불러오지 못했어요",
		description: undefined,
		action: undefined,
	},
};

export const TitleOnly: Story = {
	name: "제목만",
	args: { illustration: undefined, title: "휴지통이 비었어요", description: undefined, action: undefined },
};
