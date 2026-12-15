import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScrollArea } from "./scroll-area.tsx";

const ROWS = Array.from({ length: 12 }, (_, index) => `스크롤 줄 ${index + 1}`);

const meta = {
	title: "Components/Display/ScrollArea",
	component: ScrollArea,
	decorators: [
		(Story) => (
			<div className="flex h-40 w-64 flex-col rounded-block bg-block">
				<Story />
			</div>
		),
	],
	args: {
		children: (
			<ul className="flex flex-col gap-1 p-3 text-ink text-type-body">
				{ROWS.map((row) => (
					<li key={row}>{row}</li>
				))}
			</ul>
		),
	},
} satisfies Meta<typeof ScrollArea>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };
