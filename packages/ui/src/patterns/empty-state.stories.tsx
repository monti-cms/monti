import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, MontiActor } from "../foundation.ts";
import { EmptyState } from "./empty-state.tsx";

const meta = {
	title: "Patterns/EmptyState",
	component: EmptyState,
	args: {
		title: "글이 없어요",
		description: "새 글을 쓰면 여기에 모여요.",
		action: <Button variant="primary">새 글</Button>,
	},
} satisfies Meta<typeof EmptyState>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const MeltedMascot: Story = {
	name: "녹아 있는 마스코트",
	args: {
		illustration: <MontiActor pose="melted" size="2xl" />,
		ground: false,
	},
};

export const TitleOnly: Story = {
	name: "제목만",
	args: { title: "휴지통이 비었어요", description: undefined, action: undefined },
};
