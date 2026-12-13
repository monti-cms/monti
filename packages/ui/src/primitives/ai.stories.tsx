import type { Meta, StoryObj } from "@storybook/react-vite";
import { AiText } from "./ai.tsx";

const meta = {
	title: "Primitives/AI",
	component: AiText,
	args: { children: "Monti 블로그" },
} satisfies Meta<typeof AiText>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };
