import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { SourceDiff } from "./source-diff.tsx";

const meta = {
	title: "Translation/SourceDiff",
	tags: ["autodocs"],
	component: SourceDiff,
	decorators: [
		(Story) => (
			<div className="max-w-80">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof SourceDiff>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Added: Story = {
	name: "더함",
	args: {
		parts: [{ text: "API 키는 " }, { text: "설정 › 연결에서 " }, { text: "만든다.", change: "added" }],
	},
	play: async ({ canvas }) => {
		// 더한 글은 아래 `현재 원문` 줄에만 선다.
		const added = canvas.getByText("만든다.");
		await expect(added.tagName).toBe("INS");
		await expect(added.closest('[data-slot="source-diff-after"]')).toHaveTextContent("현재 원문");
		await expect(canvas.getByText("이전 원문")).toBeVisible();
	},
};

export const Removed: Story = {
	name: "지움",
	args: {
		parts: [{ text: "키는 " }, { text: "한 번만 ", change: "removed" }, { text: "보인다." }],
	},
	play: async ({ canvas }) => {
		// 지운 글은 위 `이전 원문` 줄에만 선다.
		const removed = canvas.getByText("한 번만");
		await expect(removed.tagName).toBe("DEL");
		await expect(removed.closest('[data-slot="source-diff-before"]')).not.toBeNull();
		await expect(canvas.getAllByText("한 번만")).toHaveLength(1);
	},
};

export const Mixed: Story = {
	name: "섞임 · 한글과 영어",
	args: {
		parts: [
			{ text: "Monti는 " },
			{ text: "Postgres", change: "removed" },
			{ text: "PostgreSQL 16", change: "added" },
			{ text: "에 글을 저장하고, " },
			{ text: "draft", change: "removed" },
			{ text: "초안", change: "added" },
			{ text: " 상태로 시작한다." },
		],
	},
};

export const Replaced: Story = {
	name: "통째로 바뀜",
	args: {
		parts: [
			{ text: "예전에 확인했던 짧은 안내 문장입니다.", change: "removed" },
			{ text: " " },
			{ text: "내용을 처음부터 다시 쓴 새 안내 문장입니다. 길어도 밑줄 없이 읽힙니다.", change: "added" },
		],
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText("예전에 확인했던 짧은 안내 문장입니다.").tagName).toBe("DEL");
		await expect(canvas.getByText(/내용을 처음부터 다시 쓴/).tagName).toBe("INS");
	},
};

export const CustomLabels: Story = {
	name: "줄 이름 바꾸기",
	args: {
		labels: { before: "Before", after: "Now" },
		parts: [
			{ text: "The key is shown " },
			{ text: "once", change: "removed" },
			{ text: "only once", change: "added" },
			{ text: "." },
		],
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Before")).toBeVisible();
		await expect(canvas.getByText("Now")).toBeVisible();
	},
};
