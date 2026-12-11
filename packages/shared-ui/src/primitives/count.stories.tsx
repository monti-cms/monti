import type { Meta, StoryObj } from "@storybook/react-vite";
import { Count } from "./count.tsx";

const meta = { title: "Status/Count", component: Count, args: { children: 148 } } satisfies Meta<typeof Count>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Warning: Story = { args: { tone: "warning", children: 3, label: "실패한 전송" } };
export const Danger: Story = { args: { tone: "danger", children: 2 } };
export const LongValue: Story = { args: { children: "1,284,390" } };
