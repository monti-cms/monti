import type { Meta, StoryObj } from "@storybook/react-vite";
import { Line } from "../stories/kit.tsx";
import { Spinner } from "./spinner.tsx";

const meta = {
	title: "Status/Spinner",
	component: Spinner,
	args: { size: "md" },
	argTypes: { size: { control: "inline-radio", options: ["md", "sm", "text"] } },
} satisfies Meta<typeof Spinner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** 상태 줄 옆에서만 직접 쓴다. 옆 글자의 잉크색을 따른다. */
export const BesideStatus: Story = {
	render: () => (
		<Line>
			<span className="mt-text-note" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
				<Spinner /> 불러오는 중
			</span>
			<span className="mt-text-caption" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
				<Spinner size="sm" /> 저장 중
			</span>
		</Line>
	),
};
