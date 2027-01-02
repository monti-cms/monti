import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";
import { tap, withTouchOnly } from "../../.storybook/gesture-client.ts";
import { ConversationList, ConversationListItem } from "./conversation-list.tsx";

const meta = {
	title: "AI/ConversationList",
	tags: ["autodocs"],
	component: ConversationListItem,
	subcomponents: { ConversationList },
	args: { title: "요약 두 문장으로 줄이기", time: "3시간 전", selected: true, onSelect: fn(), onDelete: fn() },
	decorators: [
		(Story) => (
			<div className="w-72 bg-frame px-6 py-4">
				<Story />
			</div>
		),
	],
	render: (args) => (
		<ConversationList label="지난 대화">
			<ConversationListItem {...args} />
			<ConversationListItem
				title="지난달에 쓰다 만 초안을 모두 모아 하나의 글로 합치기"
				time="어제"
				onSelect={fn()}
				onDelete={fn()}
			/>
			<ConversationListItem title="휴지통 정리" time="12월 3일" onSelect={fn()} onDelete={fn()} deleteDisabled />
		</ConversationList>
	),
} satisfies Meta<typeof ConversationListItem>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "지난 대화",
	play: async ({ args, canvas, userEvent }) => {
		const remove = canvas.getByRole("button", { name: "요약 두 문장으로 줄이기 삭제" });
		const shown = () => getComputedStyle(remove.parentElement as HTMLElement).opacity;
		// 평소에는 숨어 있다가 키보드 초점이 들어오면 보인다.
		await expect(shown()).toBe("0");
		await userEvent.tab();
		await expect(canvas.getByRole("button", { name: /^요약 두 문장으로 줄이기 3시간/ })).toHaveFocus();
		await waitFor(() => expect(shown()).toBe("1"));
		await userEvent.tab();
		await userEvent.keyboard("{Enter}");
		await expect(args.onDelete).toHaveBeenCalledOnce();
		await expect(args.onSelect).not.toHaveBeenCalled();
		await expect(canvas.getByRole("button", { name: "휴지통 정리 삭제" })).toBeDisabled();
	},
};

export const RightClick: Story = {
	name: "우클릭 삭제",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.pointer({
			keys: "[MouseRight]",
			target: canvas.getByRole("button", { name: /^요약 두 문장으로 줄이기 3시간/ }),
		});
		await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
		await expect(args.onDelete).toHaveBeenCalledOnce();
		await expect(args.onSelect).not.toHaveBeenCalled();
	},
};

export const TouchDelete: Story = {
	name: "터치에서 삭제 단추만 드러나고 삭제가 없는 대화는 시간을 유지한다",
	render: (args) => (
		<ConversationList label="지난 대화">
			<ConversationListItem {...args} />
			<ConversationListItem title="읽기 전용 대화" time="어제" onSelect={fn()} />
		</ConversationList>
	),
	play: async ({ args, canvas }) => {
		if (import.meta.env.MODE !== "test") return;
		await withTouchOnly(async () => {
			const remove = canvas.getByRole("button", { name: "요약 두 문장으로 줄이기 삭제" });
			const control = remove.parentElement as HTMLElement;
			const time = canvas.getByText("3시간 전");
			const other = canvas.getByText("어제");
			expect([control, time, other].map((element) => getComputedStyle(element).opacity)).toEqual(["1", "0", "1"]);
			expect(matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(true);
			expect([control, time].map((element) => getComputedStyle(element).transitionDuration)).toEqual(["0s", "0s"]);
			await tap(remove);
			expect(args.onDelete).toHaveBeenCalledOnce();
			expect(args.onSelect).not.toHaveBeenCalled();
		});
	},
};
