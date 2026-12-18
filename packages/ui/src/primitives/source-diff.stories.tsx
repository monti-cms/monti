import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { SourceDiff } from "./source-diff.tsx";

const meta = {
	title: "Translation/SourceDiff",
	tags: ["autodocs"],
	component: SourceDiff,
	decorators: [
		(Story) => (
			<p className="max-w-80 text-ink text-type-body">
				<Story />
			</p>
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
		await expect(canvas.getByText("만든다.").tagName).toBe("INS");
	},
};

export const Removed: Story = {
	name: "지움",
	args: {
		parts: [{ text: "키는 " }, { text: "한 번만 ", change: "removed" }, { text: "보인다." }],
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText("한 번만").tagName).toBe("DEL");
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
