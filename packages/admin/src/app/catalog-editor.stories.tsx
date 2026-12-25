import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { idOf } from "../fixtures/builders.ts";
import { type AdminAt, catalogDefaults } from "./admin-story-host.tsx";

const POST_FIRST = idOf(1, 1);
const POST_RICH = idOf(1, 13);

const meta = {
	title: "Catalog/Editor",
	...catalogDefaults,
} satisfies Meta<typeof AdminAt>;
export default meta;

type Story = StoryObj<typeof meta>;

export const DefaultPost: Story = {
	name: "기본 글 · 리치 본문",
	args: { hash: `#/c/posts/${POST_FIRST}` },
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("textbox", { name: "본문" }, { timeout: 5000 })).toBeVisible();
	},
};

export const RichBlocksPost: Story = {
	name: "모든 본문 블록 둘러보기",
	args: { hash: `#/c/posts/${POST_RICH}` },
	parameters: { layoutLint: { maxFontSizes: 7 } },
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("textbox", { name: "본문" }, { timeout: 5000 })).toBeVisible();
	},
};

export const NewPost: Story = {
	name: "새 글",
	args: { hash: "#/c/posts/new" },
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("textbox", { name: "제목" }, { timeout: 5000 })).toBeVisible();
	},
};

export const ExtremePost: Story = {
	name: "극단 데이터 · 긴 제목 · 깊은 폴더 · 모든 블록",
	args: { hash: `#/c/posts/${POST_FIRST}`, scenario: "extreme" },
	parameters: { layoutLint: { maxFontSizes: 7 } },
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("textbox", { name: "본문" }, { timeout: 5000 })).toBeVisible();
	},
};
