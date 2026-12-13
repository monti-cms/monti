import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown, Paperclip } from "lucide-react";
import { expect, fn } from "storybook/test";
import { Button, Icon } from "../foundation.ts";
import { ChatInput } from "./chat-input.tsx";
import { ChatAttachment } from "./chat-thread.tsx";

const meta = {
	title: "Patterns/ChatInput",
	tags: ["autodocs"],
	component: ChatInput,
	args: {
		onSubmit: fn(),
		onStop: fn(),
		streaming: false,
		disabled: false,
		placeholder: "Monti에게 묻기",
	},
	argTypes: { attachments: { control: false }, toolbar: { control: false } },
	decorators: [
		(Story) => (
			<div className="w-96 bg-surface-1 p-3">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof ChatInput>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		const box = canvas.getByRole("textbox", { name: "메시지" });
		await userEvent.type(box, "요약을 줄여 줘{Enter}");
		await expect(args.onSubmit).toHaveBeenCalledWith("요약을 줄여 줘");
		await expect(box).toHaveValue("");
	},
};

export const Streaming: Story = {
	name: "답 받는 중",
	args: { streaming: true },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "멈추기" }));
		await expect(args.onStop).toHaveBeenCalledOnce();
	},
};

export const WithToolbar: Story = {
	name: "붙인 파일과 도구 칸",
	args: {
		defaultValue: "이 문서를 바탕으로 글 초안을 써 줘.",
		attachments: (
			<>
				<ChatAttachment title="api-key-guide.pdf" description="PDF · 2.4MB" onRemove={fn()} />
				<ChatAttachment title="cover.png" description="올리는 중" state="uploading" />
			</>
		),
		toolbar: (
			<>
				<Button variant="quiet" size="sm" iconOnly aria-label="파일 붙이기">
					<Icon icon={Paperclip} />
				</Button>
				<Button variant="quiet" size="sm">
					Claude Sonnet <Icon icon={ChevronDown} size="sm" />
				</Button>
			</>
		),
	},
};

export const Disabled: Story = { name: "꺼짐", args: { disabled: true } };
