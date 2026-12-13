import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProgressBar } from "./progress.tsx";

const meta = {
	title: "Components/Progress",
	component: ProgressBar,
	args: { label: "진행", value: 62 },
	decorators: [(Story) => <div className="w-60">{Story()}</div>],
} satisfies Meta<typeof ProgressBar>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const WithoutLabel: Story = {
	name: "이름 없음",
	args: { label: undefined, "aria-label": "올리는 중", value: 30 },
};
