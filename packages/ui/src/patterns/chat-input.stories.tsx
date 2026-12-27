import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Image, Plus, Quote } from "lucide-react";
import { expect, fn, screen } from "storybook/test";
import { Button, Chip, Icon } from "../foundation.ts";
import { BlockGround, expectRaisedOnBlock } from "../stories/block-ground.tsx";
import { ChatInput } from "./chat-input.tsx";
import { ChatPicker, type ChatPickerItem } from "./chat-picker.tsx";
import { ChatAttachment } from "./chat-thread.tsx";

const PICKER_ITEMS: ChatPickerItem[] = [
	{ id: "e1", title: "블로그를 다시 만든 이유", kind: "entry" },
	{ id: "e2", title: "각주 달기", kind: "entry" },
	{ id: "e3", title: "자주 묻는 것", kind: "entry" },
	{ id: "m1", title: "cover.png", kind: "media" },
];

const onPick = fn();

const PLUS = (
	<ChatPicker
		items={PICKER_ITEMS}
		onPick={onPick}
		onUpload={fn()}
		trigger={
			<Button variant="quiet" iconOnly aria-label="붙이기">
				<Icon icon={Plus} />
			</Button>
		}
	/>
);

const OPEN_ENTRY = (
	<Chip icon={FileText} onRemove={fn()} removeLabel="API 키 바꾸기 빼기">
		API 키 바꾸기
	</Chip>
);

const meta = {
	title: "AI/ChatInput",
	tags: ["autodocs"],
	component: ChatInput,
	args: {
		onSubmit: fn(),
		onStop: fn(),
		streaming: false,
		disabled: false,
	},
	argTypes: { attachments: { control: false }, toolbar: { control: false }, context: { control: false } },
	decorators: [
		(Story) => (
			<div className="w-96 bg-frame p-3">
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

export const OpenEntry: Story = {
	name: "열린 글이 붙음",
	args: { context: OPEN_ENTRY, toolbar: PLUS },
};

export const ManyContext: Story = {
	name: "여러 개 붙음",
	args: {
		defaultValue: "이 문단처럼 써 줘",
		toolbar: PLUS,
		context: (
			<>
				{OPEN_ENTRY}
				<Chip icon={Quote} onRemove={fn()} removeLabel="고른 문단 빼기">
					키를 바꾸면 30초 안에 모든 곳에 퍼진다
				</Chip>
				<Chip icon={Image} onRemove={fn()} removeLabel="cover.png 빼기">
					cover.png
				</Chip>
				<Chip icon={FileText} onRemove={fn()} removeLabel="각주 달기 빼기">
					각주 달기
				</Chip>
			</>
		),
	},
};

export const Picker: Story = {
	name: "붙일 것 고르기",
	args: { context: OPEN_ENTRY, toolbar: PLUS },
	play: async ({ canvas, userEvent }) => {
		onPick.mockClear();
		await userEvent.click(canvas.getByRole("combobox", { name: "붙이기" }));
		await userEvent.type(await screen.findByPlaceholderText("글 · 미디어 찾기"), "각주");
		await expect(screen.queryByRole("option", { name: /자주 묻는 것/ })).toBeNull();
		await userEvent.click(screen.getByRole("option", { name: /각주 달기/ }));
		await expect(onPick).toHaveBeenCalledWith(PICKER_ITEMS[1]);
	},
};

export const WithFiles: Story = {
	name: "올리는 파일",
	args: {
		defaultValue: "이 문서를 바탕으로 글 초안을 써 줘.",
		attachments: (
			<>
				<ChatAttachment title="api-key-guide.pdf" description="PDF · 2.4MB" onRemove={fn()} />
				<ChatAttachment title="cover.png" description="올리는 중" state="uploading" />
			</>
		),
		toolbar: PLUS,
	},
};

export const Disabled: Story = { name: "꺼짐", args: { disabled: true } };

/** 앞선 요청을 준비하는 동안: 글은 쓸 수 있지만 Enter로도 버튼으로도 보내지 않는다. */
export const SubmitDisabled: Story = {
	name: "보내기만 꺼짐",
	args: { submitDisabled: true },
	play: async ({ args, canvas, userEvent }) => {
		const input = canvas.getByRole("textbox", { name: "메시지" });
		await userEvent.type(input, "이어서 부탁해{Enter}");
		await expect(input).toHaveValue("이어서 부탁해");
		await expect(canvas.getByRole("button", { name: "보내기" })).toBeDisabled();
		await expect(args.onSubmit).not.toHaveBeenCalled();
	},
};

/** 흰 판(에이전트 페이지) 위: 테두리 없이 한 단계 다른 채운 면으로 서고, 안의 칩은 그보다 한 단계 더 짙다. */
export const OnBlock: Story = {
	name: "흰 판 위",
	args: { context: OPEN_ENTRY, toolbar: PLUS },
	globals: { theme: "light" },
	decorators: [
		(Story) => (
			<BlockGround>
				<Story />
			</BlockGround>
		),
	],
	play: ({ canvasElement }) =>
		expectRaisedOnBlock(canvasElement, "[data-slot=input-group]", { fills: ["[data-slot=chip]"] }),
};

export const OnBlockDark: Story = { ...OnBlock, name: "흰 판 위 · 어둡게", globals: { theme: "dark" } };
