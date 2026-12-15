import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { expect, fn, screen, userEvent } from "storybook/test";
import { SuggestedText, SuggestionCard } from "./suggestion.tsx";

const meta = {
	title: "Patterns/Suggestion",
	component: SuggestedText,
	args: { number: 1, onOpen: fn() },
	// 본문은 늘 흰 판 위에 선다. 넣을 글의 옅은 빨간 면을 실제로 서는 바탕에서 본다.
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="rounded-block bg-block p-5">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof SuggestedText>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 본문 문단 속 제안 표시: 바꾸기(지운 글 + 넣을 글), 고쳐 쓰기(빨간 글자와 옅은 빨간 면), 넣기(번호만). */
export const InText: Story = {
	name: "본문 속 제안 표시",
	render: (args) => (
		<p className="m-0 max-w-160 text-ink text-type-body">
			세 번째로 블로그를 갈아엎었다.{" "}
			<SuggestedText
				{...args}
				before="이번에는 정말로 마지막이라고 몇 번이나 다짐했지만,"
				text="이번이 마지막이다."
				active
			/>{" "}
			쓰기는 편했지만 <SuggestedText {...args} number={2} text="주소가 길고 읽기 어려웠고" />, 다른 언어로 옮긴 글을
			묶을 수 없었다. <SuggestedText {...args} number={3} />
			받을지 말지는 언제나 내가 정한다.
		</p>
	),
};

const onFollowUp = fn();
const onAccept = fn();

function CardDemo() {
	const anchor = useRef<HTMLParagraphElement>(null);
	const [open, setOpen] = useState(true);
	return (
		<div className="h-60">
			<p ref={anchor} className="m-0 max-w-160 text-ink">
				세 번째로 블로그를 갈아엎었다. 이번이 마지막이다.
			</p>
			<SuggestionCard
				open={open}
				onOpenChange={setOpen}
				anchor={anchor}
				index={1}
				total={2}
				onPrevious={fn()}
				onNext={fn()}
				label="더 짧게"
				onReject={fn()}
				onAccept={onAccept}
				onFollowUp={onFollowUp}
			>
				<p className="m-0">같은 말을 되풀이해요. 횟수는 앞 문장에 이미 있어서 줄였어요.</p>
			</SuggestionCard>
		</div>
	);
}

/** 제안 표시를 누르면 문단 아래에 뜨는 창: 눈 · 하는 일 · 차례, 고친 까닭, 이어서 부탁하기 · 거절 · 수락. */
export const Card: Story = {
	name: "제안 창",
	render: () => <CardDemo />,
	play: async () => {
		const box = await screen.findByRole("textbox", { name: "이어서 부탁하기" });
		await userEvent.type(box, "말투는 그대로{Enter}");
		await expect(onFollowUp).toHaveBeenCalledWith("말투는 그대로");
		await expect(box).toHaveValue("");
		// 두 번 눌러도 다음 제안까지 수락하지 않는다.
		await userEvent.dblClick(screen.getByRole("button", { name: "수락" }));
		await expect(onAccept).toHaveBeenCalledOnce();
	},
};
