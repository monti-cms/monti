import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { LoadMore, type LoadMoreProps } from "./load-more.tsx";

const meta = {
	title: "Components/Actions/LoadMore",
	component: LoadMore,
	args: { label: "더 보기", onLoadMore: fn() },
} satisfies Meta<typeof LoadMore>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 묶음(6줄)마다 이어 붙는 목록. `paused`는 끝이 보여도 저절로 부르지 않는 동안이다. */
function Batches({ onLoadMore, paused = false, label }: LoadMoreProps) {
	const [count, setCount] = useState(6);
	const [loading, setLoading] = useState(false);
	const load = () => {
		onLoadMore();
		setLoading(true);
		setTimeout(() => {
			setCount((prev) => prev + 6);
			setLoading(false);
		}, 30);
	};
	return (
		<div data-testid="scroller" className="h-40 overflow-y-auto">
			{Array.from({ length: count }, (_, index) => `글 ${index + 1}`).map((title) => (
				<p key={title} className="h-10">
					{title}
				</p>
			))}
			{count < 18 ? <LoadMore label={label} loading={loading} paused={paused} onLoadMore={load} /> : null}
		</div>
	);
}

export const AutoOnScroll: Story = {
	name: "끝이 보이면 이어 부른다",
	render: (args) => <Batches {...args} />,
	play: async ({ args, canvas }) => {
		await new Promise((resolve) => setTimeout(resolve, 100));
		await expect(args.onLoadMore).not.toHaveBeenCalled();
		const scroller = canvas.getByTestId("scroller");
		scroller.scrollTop = scroller.scrollHeight;
		await waitFor(() => expect(canvas.getByText("글 12")).toBeInTheDocument());
		await expect(args.onLoadMore).toHaveBeenCalledOnce();
		scroller.scrollTop = scroller.scrollHeight;
		await waitFor(() => expect(canvas.getByText("글 18")).toBeInTheDocument());
		await expect(canvas.queryByRole("button")).toBeNull();
	},
};

export const Paused: Story = {
	name: "멈춘 동안은 눌러야 부른다",
	args: { paused: true },
	play: async ({ args, canvas, userEvent }) => {
		await new Promise((resolve) => setTimeout(resolve, 100));
		await expect(args.onLoadMore).not.toHaveBeenCalled();
		await userEvent.click(canvas.getByRole("button", { name: "더 보기" }));
		await expect(args.onLoadMore).toHaveBeenCalledOnce();
	},
};

export const Failed: Story = {
	name: "못 불러옴",
	args: { error: "더 불러오지 못했어요" },
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.getByRole("alert")).toHaveTextContent("더 불러오지 못했어요");
		await new Promise((resolve) => setTimeout(resolve, 100));
		// 실패한 뒤에는 끝이 보여도 저절로 다시 부르지 않는다.
		await expect(args.onLoadMore).not.toHaveBeenCalled();
		await userEvent.click(canvas.getByRole("button", { name: "더 보기" }));
		await expect(args.onLoadMore).toHaveBeenCalledOnce();
	},
};

export const Loading: Story = {
	name: "불러오는 중",
	args: { loading: true },
	play: async ({ args, canvas }) => {
		await expect(canvas.getByRole("button")).toHaveAttribute("aria-busy", "true");
		await new Promise((resolve) => setTimeout(resolve, 100));
		await expect(args.onLoadMore).not.toHaveBeenCalled();
	},
};
