import type { Meta, StoryObj } from "@storybook/react-vite";
import { AiMark, AiText } from "./ai.tsx";

const meta = {
	title: "Primitives/AI",
	component: AiText,
	args: { children: "Monti 블로그" },
} satisfies Meta<typeof AiText>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const WithMark: Story = {
	name: "말랑별과 함께",
	render: (args) => (
		<span className="inline-flex items-center gap-1">
			<AiText {...args} />
			<AiMark />
		</span>
	),
};
