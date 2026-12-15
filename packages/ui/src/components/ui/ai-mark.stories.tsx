import type { Meta, StoryObj } from "@storybook/react-vite";
import { AiMark } from "./ai-mark.tsx";

const meta = {
	title: "Components/AiMark",
	component: AiMark,
} satisfies Meta<typeof AiMark>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };
