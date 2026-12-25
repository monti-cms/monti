import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { idOf } from "../fixtures/builders.ts";
import { type AdminAt, catalogDefaults } from "./admin-story-host.tsx";

const TAG_FIRST = idOf(1, 2001);

const meta = {
	title: "Catalog/List",
	...catalogDefaults,
} satisfies Meta<typeof AdminAt>;
export default meta;

type Story = StoryObj<typeof meta>;

export const DefaultList: Story = {
	name: "기본 글 목록",
	args: { hash: "#/c/posts" },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^글/ })).toBeVisible(), { timeout: 5000 });
	},
};

export const ExtremeList: Story = {
	name: "극단 데이터 · 폴더 100개 · 컬렉션 16개 · 1000개 글",
	args: { hash: "#/c/posts", scenario: "extreme" },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^글/ })).toBeVisible(), { timeout: 5000 });
	},
};

export const EmptyList: Story = {
	name: "빈 글 목록",
	args: { hash: "#/c/posts", scenario: "empty" },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^글/ })).toBeVisible(), { timeout: 5000 });
	},
};

export const TagSidePanel: Story = {
	name: "태그 목록 · 사이드 패널 편집 (본문 없음)",
	args: { hash: `#/c/tags?entry=${TAG_FIRST}` },
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("textbox", { name: "이름" }, { timeout: 5000 })).toBeVisible();
	},
};
