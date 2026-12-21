import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { type AdminAt, catalogDefaults } from "./admin-story-host.tsx";

const meta = {
	title: "Catalog/Media",
	...catalogDefaults,
} satisfies Meta<typeof AdminAt>;
export default meta;

type Story = StoryObj<typeof meta>;

export const DefaultMedia: Story = {
	name: "기본 미디어",
	args: { hash: "#/media" },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible(), { timeout: 5000 });
	},
};

export const ExtremeMedia: Story = {
	name: "극단 데이터 · 긴 파일명 · 20개 폴더",
	args: { hash: "#/media", scenario: "extreme" },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible(), { timeout: 5000 });
	},
};

export const EmptyMedia: Story = {
	name: "빈 미디어",
	args: { hash: "#/media", scenario: "empty" },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible(), { timeout: 5000 });
	},
};
