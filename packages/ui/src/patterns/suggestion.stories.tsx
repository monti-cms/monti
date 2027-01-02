import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import loop from "../assets/monti-loop.json";
import { DiffRemoved, Field, Textarea } from "../foundation.ts";
import { prefersReducedMotion, withMotion } from "../stories/reduced-motion.ts";
import { ChatItem, ChatMessage } from "./chat-thread.tsx";
import { SuggestedText, SuggestionCard } from "./suggestion.tsx";

const meta = {
	title: "AI/Suggestion",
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

/** 부탁을 보내면 `생각하는 중`이 서고, 잠시 뒤 답이 오며 본문의 제안이 그 자리에서 바뀐다. */
function CardDemo({ talk = [] }: { talk?: readonly string[] }) {
	const anchor = useRef<HTMLParagraphElement>(null);
	const [open, setOpen] = useState(true);
	const [asked, setAsked] = useState(talk);
	const [busy, setBusy] = useState(false);
	return (
		<div className="h-60">
			<p ref={anchor} className="m-0 max-w-160 text-ink text-type-body">
				설정의 관리자 탭에서{" "}
				<SuggestedText number={1} before="키를" text="새 키를" active={open} onOpen={() => setOpen(true)} /> 만든다.
			</p>
			<SuggestionCard
				open={open}
				onOpenChange={setOpen}
				anchor={anchor}
				proposalId="p-1"
				index={1}
				total={5}
				onPrevious={fn()}
				onNext={fn()}
				onReject={fn()}
				onAccept={onAccept}
				anchorId={asked.length > 0 ? `ask-${asked.length - 1}` : undefined}
				busy={busy}
				onFollowUp={(text) => {
					onFollowUp(text);
					setAsked([...asked, text]);
					setBusy(true);
				}}
			>
				{asked.length > 0
					? asked.map((text, index) => (
							<ChatItem key={text} messageId={`ask-${index}`}>
								<ChatMessage from="user">{text}</ChatMessage>
							</ChatItem>
						))
					: null}
				{talk.length > 0 && !busy ? (
					<ChatItem messageId="answer">
						<ChatMessage from="assistant">이미 있는 키를 고르는 일로 읽히지 않게 ‘새’를 붙였어요.</ChatMessage>
					</ChatItem>
				) : null}
			</SuggestionCard>
		</div>
	);
}

/** 제안을 누르면 문단 아래에 뜨는 창: 눈 · 차례 · 거절 · 수락, 이어서 부탁하기. 보내면 그 사이에 대화가 쌓인다. */
export const Card: Story = {
	name: "제안 창",
	render: () => <CardDemo />,
	play: async ({ canvas }) => {
		// 두 번 눌러도 다음 제안까지 수락하지 않는다.
		await userEvent.dblClick(await screen.findByRole("button", { name: "수락" }));
		await expect(onAccept).toHaveBeenCalledOnce();
		const box = screen.getByRole("textbox", { name: "이어서 부탁하기" });
		await userEvent.type(box, "관리자 키라고 분명히 써 줘{Enter}");
		await expect(onFollowUp).toHaveBeenCalledWith("관리자 키라고 분명히 써 줘");
		await expect(box).toHaveValue("");
		await expect(screen.getByText("생각하는 중")).toBeVisible();
		await expect(screen.getByRole("button", { name: "수락" })).toBeDisabled();
		// 취소선을 눌러도 다시 열린다.
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await userEvent.click(canvas.getByText("키를"));
		await expect(await screen.findByRole("dialog", { name: "제안 1 / 5" })).toBeInTheDocument();
	},
};

/** 창을 닫았다 다시 열어도 같은 제안이면 쓰던 글이 남는다. */
export const DraftSurvivesClose: Story = {
	name: "닫았다 열어도 쓰던 글이 남는다",
	render: () => <CardDemo />,
	play: async ({ canvas }) => {
		await userEvent.type(await screen.findByRole("textbox", { name: "이어서 부탁하기" }), "더 짧게");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await userEvent.click(canvas.getByText("키를"));
		await expect(await screen.findByRole("textbox", { name: "이어서 부탁하기" })).toHaveValue("더 짧게");
	},
};

/** 주고받은 말이 있을 때. 길어지면 대화만 스크롤되고 답하는 단추와 입력칸은 제자리에 남는다. */
export const Talk: Story = { name: "제안 창 · 대화", render: () => <CardDemo talk={["왜 ‘새’를 붙였어?"]} /> };

/** 차례를 넘길 수 있는 제안 창. 제안마다 본문의 다른 곳을 고친다. */
function StepDemo() {
	const anchor = useRef<HTMLParagraphElement>(null);
	const [at, setAt] = useState(1);
	return (
		<div className="h-60">
			<p ref={anchor} className="m-0 max-w-160 text-ink text-type-body">
				설정의 관리자 탭에서 <SuggestedText number={at} before="키를" text="새 키를" active onOpen={() => undefined} />{" "}
				만든다.
			</p>
			<SuggestionCard
				open
				onOpenChange={() => undefined}
				anchor={anchor}
				proposalId={`p-${at}`}
				index={at}
				total={3}
				onPrevious={() => setAt((n) => (n === 1 ? 3 : n - 1))}
				onNext={() => setAt((n) => (n === 3 ? 1 : n + 1))}
				onReject={() => undefined}
				onAccept={() => undefined}
				onFollowUp={() => undefined}
			/>
		</div>
	);
}

/** 이어서 부탁할 글은 그 제안의 것이다. 다른 제안으로 넘기면 칸이 비고, 돌아와도 비어 있다. */
export const FollowUpPerProposal: Story = {
	name: "넘기면 이어 부탁 칸이 빈다",
	render: () => <StepDemo />,
	play: async () => {
		await userEvent.type(await screen.findByRole("textbox", { name: "이어서 부탁하기" }), "더 짧게");
		await userEvent.click(screen.getByRole("button", { name: "다음 제안" }));
		await expect(await screen.findByRole("dialog", { name: "제안 2 / 3" })).toBeInTheDocument();
		await expect(screen.getByRole("textbox", { name: "이어서 부탁하기" })).toHaveValue("");
		await userEvent.click(screen.getByRole("button", { name: "이전 제안" }));
		await expect(await screen.findByRole("dialog", { name: "제안 1 / 3" })).toBeInTheDocument();
		await expect(screen.getByRole("textbox", { name: "이어서 부탁하기" })).toHaveValue("");
	},
};

function SettingsDemo() {
	const anchor = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	return (
		<div ref={anchor} className="ms-auto w-75">
			<Field
				label="요약"
				proposal={{ onReject: () => undefined, onAccept: () => undefined, onOpen: () => setOpen(true), open }}
			>
				<Textarea
					rows={3}
					value="관리 화면에서 API 키를 넣는 길을 안내한다."
					onChange={() => undefined}
					diff={
						<>
							관리 화면에서 API 키를 넣는 길을 <DiffRemoved>차근차근</DiffRemoved> 안내한다.
						</>
					}
				/>
			</Field>
			<SuggestionCard
				open={open}
				onOpenChange={setOpen}
				anchor={anchor}
				side="left"
				proposalId="p-3"
				index={3}
				total={5}
				onPrevious={() => undefined}
				onNext={() => undefined}
				onReject={() => undefined}
				onAccept={() => undefined}
				onFollowUp={() => undefined}
			/>
		</div>
	);
}

/** 글 설정: 칸 이름 옆의 고리를 누르면 같은 창이 패널 왼쪽에 떠서 아래 칸들을 가리지 않는다. */
export const Settings: Story = {
	name: "글 설정의 제안 창",
	beforeEach: withMotion,
	render: () => <SettingsDemo />,
	play: async ({ canvas }) => {
		const mark = canvas.getByRole("button", { name: "요약 제안 보기" });
		const ink = mark.querySelector("path");
		await waitFor(() => expect(ink).toHaveAttribute("d", loop.d), { timeout: 3000 });
		// 올리면 고리가 처음부터 다시 그어진다. 움직임 줄이기에서는 다 그은 채로 있다.
		await userEvent.hover(mark);
		if (!prefersReducedMotion()) await expect(ink).not.toHaveAttribute("d", loop.d);
		await waitFor(() => expect(ink).toHaveAttribute("d", loop.d), { timeout: 3000 });
		await userEvent.click(mark);
		await expect(await screen.findByRole("dialog", { name: "제안 3 / 5" })).toBeInTheDocument();
		await expect(mark).toHaveAttribute("aria-expanded", "true");
		await expect(canvas.getByRole("textbox", { name: "요약" })).toHaveAccessibleDescription("Monti가 제안한 값");
	},
};
