import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { type AdminAt, catalogDefaults } from "./admin-story-host.tsx";

const meta = {
	title: "Catalog/Trash",
	...catalogDefaults,
} satisfies Meta<typeof AdminAt>;
export default meta;

type Story = StoryObj<typeof meta>;

export const DefaultTrash: Story = {
	name: "기본 휴지통",
	args: { hash: "#/trash" },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^휴지통/ })).toBeVisible(), { timeout: 5000 });
	},
};

export const ExtremeTrash: Story = {
	name: "극단 데이터 · 휴지통 500개",
	args: { hash: "#/trash", scenario: "extreme" },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^휴지통/ })).toBeVisible(), { timeout: 5000 });
	},
};

export const EmptyTrash: Story = {
	name: "빈 휴지통",
	args: { hash: "#/trash", scenario: "empty" },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^휴지통/ })).toBeVisible(), { timeout: 5000 });
	},
};
