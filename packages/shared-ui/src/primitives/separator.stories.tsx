import type { Meta, StoryObj } from "@storybook/react-vite";
import { Separator } from "./separator.tsx";

const meta = { title: "Status/Separator", component: Separator } satisfies Meta<typeof Separator>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Horizontal: Story = {};
export const Vertical: Story = { args: { orientation: "vertical" } };
export const Control: Story = { args: { orientation: "vertical", length: "control" } };
export const Bar: Story = { args: { orientation: "vertical", length: "bar" } };
export const Flush: Story = { args: { orientation: "vertical", length: "bar", flush: true } };
export const WithLabel: Story = { args: { label: "또는" } };
