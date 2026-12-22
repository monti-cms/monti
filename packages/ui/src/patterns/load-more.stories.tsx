import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { ScrollArea } from "../foundation.ts";
import { LoadMore, type LoadMoreProps } from "./load-more.tsx";

const meta = {
	title: "Components/Actions/LoadMore",
	component: LoadMore,
	args: { label: "더 보기", onLoadMore: fn() },
} satisfies Meta<typeof LoadMore>;
export default meta;

type Story = StoryObj<typeof meta>;

const BATCH = 30;

/** 묶음(30줄 · 1200px)마다 이어 붙는 목록. 끝이 640px 안으로 가까워지면 다음 묶음을 부른다. */
function Batches({ onLoadMore, label }: LoadMoreProps) {
	const [count, setCount] = useState(BATCH);
	const [loading, setLoading] = useState(false);
	const load = () => {
		onLoadMore();
		setLoading(true);
		setTimeout(() => {
			setCount((prev) => prev + BATCH);
			setLoading(false);
		}, 30);
	};
	return (
		<div className="flex h-40 flex-col">
			<ScrollArea>
				{Array.from({ length: count }, (_, index) => `글 ${index + 1}`).map((title) => (
					<p key={title} className="h-10">
						{title}
					</p>
				))}
				{count < BATCH * 3 ? <LoadMore label={label} loading={loading} onLoadMore={load} /> : null}
			</ScrollArea>
		</div>
	);
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));
const area = (root: HTMLElement) => root.querySelector('[data-slot="load-more"]');

export const AutoOnScroll: Story = {
	name: "끝에 닿기 640px 전에 이어 부른다",
	render: (args) => <Batches {...args} />,
	play: async ({ args, canvas, canvasElement }) => {
		await settle();
		await expect(args.onLoadMore).not.toHaveBeenCalled();
		const viewport = canvasElement.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement;
		// 끝까지 500px 넘게 남은 자리다.
		viewport.scrollTop = viewport.scrollHeight - viewport.clientHeight - 500;
		await waitFor(() => expect(canvas.getByText("글 60")).toBeInTheDocument());
		await settle();
		await expect(args.onLoadMore).toHaveBeenCalledOnce();
		viewport.scrollTop = viewport.scrollHeight;
		await waitFor(() => expect(canvas.getByText("글 90")).toBeInTheDocument());
		await expect(area(canvasElement)).toBeNull();
	},
};

export const KeyboardButton: Story = {
	name: "쉴 때는 보이지 않고, 글쇠로 들어오면 단추가 드러난다",
	args: { paused: true },
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		await settle();
		await expect(args.onLoadMore).not.toHaveBeenCalled();
		await expect(area(canvasElement)?.getBoundingClientRect().height).toBeLessThanOrEqual(1);
		await userEvent.tab();
		const button = canvas.getByRole("button", { name: "더 보기" });
		await expect(button).toHaveFocus();
		await expect(button.getBoundingClientRect().height).toBe(24);
		await userEvent.keyboard("{Enter}");
		await expect(args.onLoadMore).toHaveBeenCalledOnce();
	},
};

export const Failed: Story = {
	name: "못 불러옴",
	args: { error: "더 불러오지 못했어요" },
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		await expect(canvas.getByRole("alert")).toHaveTextContent("더 불러오지 못했어요");
		await expect(area(canvasElement)?.getBoundingClientRect().height).toBe(36);
		await settle();
		// 실패한 뒤에는 끝이 보여도 저절로 다시 부르지 않는다.
		await expect(args.onLoadMore).not.toHaveBeenCalled();
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		await expect(args.onLoadMore).toHaveBeenCalledOnce();
	},
};

export const Loading: Story = {
	name: "불러오는 중",
	args: { loading: true },
	play: async ({ args, canvas, canvasElement }) => {
		await expect(area(canvasElement)).toHaveAttribute("aria-busy", "true");
		await expect(canvas.queryByRole("button")).toBeNull();
		await settle();
		await expect(args.onLoadMore).not.toHaveBeenCalled();
	},
};
