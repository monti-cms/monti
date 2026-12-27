import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { ChatMarkdown } from "./chat-markdown.tsx";
import { ChatMessage } from "./chat-thread.tsx";

const meta = {
	title: "AI/ChatMarkdown",
	tags: ["autodocs"],
	component: ChatMarkdown,
	args: {
		children: [
			"## 이번 주 발행",
			"초안 **3편**을 찾았어요. `published` 상태인 글은 *빼고* 골랐어요.",
			"1. API 키 넣기\n2. 각주 달기\n   - 본문 끝 각주\n   - 옆 각주\n3. ~~블로그를 다시 만든 이유~~",
			"> 예약 발행은 아직 없어요.",
			"| 글 | 상태 |\n|---|---:|\n| API 키 넣기 | 초안 |\n| 각주 달기 | 발행 |",
			"```ts\nconst posts = await monti.entries.list({ collection: 'posts' });\n```",
			"더 보려면 [글 목록](#/c/posts)이나 https://example.com 을 여세요.",
		].join("\n\n"),
	},
	decorators: [
		(Story) => (
			<div className="w-96 bg-frame p-4">
				<ChatMessage from="assistant">
					<Story />
				</ChatMessage>
			</div>
		),
	],
} satisfies Meta<typeof ChatMarkdown>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "서식",
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("heading", { name: "이번 주 발행" })).toBeVisible();
		await expect(canvas.getByText("3편").tagName).toBe("STRONG");
		await expect(canvas.getByRole("table")).toBeVisible();
		await expect(canvas.getByRole("link", { name: "글 목록" })).toHaveAttribute("href", "#/c/posts");
		await expect(canvas.getByRole("link", { name: "https://example.com" })).toHaveAttribute("target", "_blank");
	},
};

/** 답에 든 HTML은 글자로만 보이고, 위험한 주소는 링크가 되지 않으며, 그림은 불러오지 않는다. */
export const Unsafe: Story = {
	name: "안전하지 않은 글",
	args: {
		children: [
			'<img src="x" onerror="alert(1)"> <b>굵게</b>',
			"[누르기](javascript:alert(1)) [밖으로](//evil.example)",
			"![그림](https://example.com/pixel.png)",
		].join("\n\n"),
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(canvasElement.querySelector("img, b")).toBeNull();
		await expect(canvas.getByText(/onerror/)).toBeVisible();
		await expect(canvas.getByText("누르기").closest("a")).toBeNull();
		await expect(canvas.getByText("밖으로").closest("a")).toBeNull();
		await expect(canvas.getByRole("link", { name: "그림" })).toBeVisible();
	},
};

/** 흘러드는 중이라 코드 울타리가 아직 닫히지 않은 글. */
export const Streaming: Story = {
	name: "흘러드는 중",
	args: { children: "이렇게 부르면 **돼요\n\n```ts\nconst site = " },
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByText(/이렇게 부르면/)).toBeVisible();
		await expect(canvasElement.querySelector('[data-slot="code-block"]')).toHaveTextContent("const site =");
	},
};
