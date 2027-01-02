import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Banner, LoadErrorBanner } from "./banner.tsx";

const meta = {
	title: "Components/Feedback/Banner",
	component: Banner,
	args: { children: "저장하지 않은 변경이 있어요" },
} satisfies Meta<typeof Banner>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Info: Story = {
	name: "안내",
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("status")).toHaveTextContent("저장하지 않은 변경이 있어요");
	},
};

export const ErrorTone: Story = {
	name: "오류",
	args: { tone: "error", children: "저장하지 못했어요" },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("alert")).toHaveTextContent("저장하지 못했어요");
	},
};

export const ReadErrors: Story = {
	name: "조회 오류와 다시 시도: 표준 · 좁은 줄 · 팝오버",
	render: () => (
		<div className="flex max-w-lg flex-col gap-4">
			<LoadErrorBanner variant="standard" title="목록을 불러오지 못했어요" retryLabel="다시 시도" onRetry={() => {}} />
			<div className="flex max-w-80 flex-col gap-4">
				<LoadErrorBanner
					title="최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요."
					retryLabel="다시 시도"
					onRetry={() => {}}
				/>
				<LoadErrorBanner variant="small" title="자료를 불러오지 못했어요" retryLabel="다시 시도" onRetry={() => {}} />
				<LoadErrorBanner
					variant="inline"
					title="최신 태그를 불러오지 못했어요. 이전 태그를 표시하고 있어요."
					retryLabel="다시 시도"
					onRetry={() => {}}
				/>
			</div>
		</div>
	),
};
