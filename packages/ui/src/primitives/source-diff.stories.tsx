import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { SourceDiff } from "./source-diff.tsx";

const meta = {
	title: "Translation/SourceDiff",
	tags: ["autodocs"],
	component: SourceDiff,
	decorators: [
		(Story) => (
			<div data-monti-surface="popover" className="w-88 rounded-around-3 bg-popover p-4 shadow-float">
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
	play: async ({ canvas, canvasElement }) => {
		// 더한 글은 그대로인 글과 한 문단에 섞이고, 줄 이름은 없다.
		const added = canvas.getByText("만든다.");
		await expect(added.tagName).toBe("INS");
		await expect(added.closest('[data-slot="source-diff"]')).toHaveTextContent("API 키는 설정 › 연결에서 만든다.");
		await expect(canvasElement).not.toHaveTextContent("현재 원문");
	},
};

/** 면 · 테두리 · 줄 이름 없이 판 위에 바로 선다. */
export const Borderless: Story = {
	name: "판 위 한 문단",
	args: {
		parts: [
			{ text: "키는 " },
			{ text: "한 번만 ", change: "removed" },
			{ text: "늘 ", change: "added" },
			{ text: "보인다." },
		],
	},
	play: async ({ canvasElement }) => {
		const diff = canvasElement.querySelector('[data-slot="source-diff"]') as HTMLElement;
		await expect(diff.tagName).toBe("P");
		await expect(getComputedStyle(diff).backgroundColor).toBe("rgba(0, 0, 0, 0)");
		await expect(getComputedStyle(diff).paddingLeft).toBe("0px");
		const removed = canvasElement.querySelector("del") as HTMLElement;
		await expect(getComputedStyle(removed).borderTopWidth).toBe("0px");
	},
};

export const Removed: Story = {
	name: "지움",
	args: {
		parts: [{ text: "키는 " }, { text: "한 번만 ", change: "removed" }, { text: "보인다." }],
	},
	play: async ({ canvas }) => {
		// 지운 글은 한 번만, 제자리에 취소선으로 선다.
		const removed = canvas.getByText("한 번만");
		await expect(removed.tagName).toBe("DEL");
		await expect(getComputedStyle(removed).textDecorationLine).toBe("line-through");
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
			{ text: "내용을 처음부터 다시 쓴 새 안내 문장입니다. 길어도 두 글이 섞이지 않고 읽힙니다.", change: "added" },
		],
	},
	play: async ({ canvas, canvasElement }) => {
		// 남는 글이 없으면 이전 글 아래에 지금 글을 두 문단으로 쌓는다.
		await expect(canvas.getByText("예전에 확인했던 짧은 안내 문장입니다.").tagName).toBe("DEL");
		await expect(canvas.getByText(/내용을 처음부터 다시 쓴/).tagName).toBe("INS");
		await expect(canvasElement.querySelectorAll('[data-slot="source-diff"] p')).toHaveLength(2);
	},
};
