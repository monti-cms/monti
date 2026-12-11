import type { Meta, StoryObj } from "@storybook/react-vite";
import { Settings, TrashCan } from "../icons.ts";
import { Icon } from "./icon.tsx";

const meta = { title: "Primitives/Icon", component: Icon, args: { icon: Settings } } satisfies Meta<typeof Icon>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Decorative: Story = {};
export const Named: Story = { args: { label: "설정" } };
export const Sizes: Story = {
	render: () => (
		<div>
			<Icon icon={Settings} size="xs" />
			<Icon icon={Settings} size="sm" />
			<Icon icon={Settings} />
			<Icon icon={Settings} size="lg" />
		</div>
	),
};
export const Tones: Story = {
	render: () => (
		<div>
			<Icon icon={Settings} tone="muted" />
			<Icon icon={TrashCan} tone="danger" />
			<Icon icon={Settings} tone="warning" />
			<Icon icon={Settings} tone="success" />
		</div>
	),
};
