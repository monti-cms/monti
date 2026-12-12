import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { fn } from "storybook/test";
import {
	ChatProposal,
	FieldSuggestion,
	SuggestedText,
	SuggestionCard,
	SuggestionDiff,
	SuggestionMessage,
} from "./suggestion.tsx";

const meta = {
	title: "Patterns/Suggestion",
	component: SuggestedText,
	args: { number: 1, onOpen: fn() },
} satisfies Meta<typeof SuggestedText>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 본문 문단 속 제안 표시: 바꾸기(지운 글 + 넣을 글), 고쳐 쓰기(밑줄), 넣기(번호만). */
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

function CardDemo() {
	const anchor = useRef<HTMLParagraphElement>(null);
	const [open, setOpen] = useState(true);
	return (
		<div className="h-120">
			<p ref={anchor} className="m-0 max-w-160 text-ink">
				세 번째로 블로그를 갈아엎었다. 이번이 마지막이다.
			</p>
			<SuggestionCard
				open={open}
				onOpenChange={setOpen}
				anchor={anchor}
				index={1}
				total={3}
				onPrevious={fn()}
				onNext={fn()}
				number={1}
				label="더 짧게"
				onReject={fn()}
				onAccept={fn()}
				onFollowUp={fn()}
			>
				<SuggestionMessage from="monti" time="방금">
					<SuggestionDiff before="이번에는 정말로 마지막이라고 몇 번이나 다짐했지만," after="이번이 마지막이다." />
					<p className="m-0">같은 말을 되풀이해요. 횟수는 앞 문장에 이미 있어서 줄였어요.</p>
				</SuggestionMessage>
				<SuggestionMessage from="me" time="1분 전">
					더 부드럽게, 말투는 그대로 두고
				</SuggestionMessage>
			</SuggestionCard>
		</div>
	);
}

/** 제안 표시를 누르면 문단 아래에 뜨는 카드: 차례 넘기기, 버리기 · 받기, 이어서 요청. */
export const Card: Story = { name: "제안 카드", render: () => <CardDemo /> };

/** 대화에 붙는 제안 줄과, 입력칸 자리에 선 제안 상자. */
export const InChatAndField: Story = {
	name: "대화 속 제안 · 칸 제안",
	render: () => (
		<div className="flex w-84 flex-col gap-4">
			<ChatProposal number={1} label="더 짧게" description="본문에 표시했어요" onOpen={fn()} />
			<ChatProposal number={2} label="고쳐 쓰기" description="받았어요" settled onOpen={fn()} />
			<FieldSuggestion onReject={fn()} onAccept={fn()}>
				세 번째로 블로그를 다시 만들며, 쓰기·옮기기·발행을 한곳에 모은 작은 CMS 이야기.
			</FieldSuggestion>
		</div>
	),
};
