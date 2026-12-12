import type { Meta, StoryObj } from "@storybook/react-vite";
import { MontiEyes, MontiLogo } from "./brand.tsx";

const meta = {
	title: "Primitives/Brand",
	component: MontiLogo,
	args: { size: "md", label: "Monti" },
} satisfies Meta<typeof MontiLogo>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Sizes: Story = {
	name: "크기",
	render: () => (
		<div className="flex items-end gap-6">
			<MontiLogo size="sm" />
			<MontiLogo size="md" />
			<MontiLogo size="lg" />
		</div>
	),
};

export const Eyes: Story = {
	name: "눈",
	render: () => (
		<div className="flex items-end gap-6">
			<MontiEyes size="sm" />
			<MontiEyes size="md" />
			<MontiEyes size="lg" />
		</div>
	),
};
