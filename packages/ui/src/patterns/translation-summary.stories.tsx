import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { TranslationSummary } from "./translation-summary.tsx";

const meta = {
	title: "Translation/TranslationSummary",
	tags: ["autodocs"],
	component: TranslationSummary,
	args: { outdated: 3, unseen: 5, onNextOutdated: fn(), onNextUnseen: fn() },
	decorators: [
		(Story) => (
			<div data-testid="summary" className="flex h-10 items-center">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof TranslationSummary>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Both: Story = {
	name: "바뀜과 미확인",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "다음 원문 바뀜으로 이동 (3곳)" }));
		await expect(args.onNextOutdated).toHaveBeenCalledOnce();
		await userEvent.click(canvas.getByRole("button", { name: "다음 확인 안 한 곳으로 이동 (5곳)" }));
		await expect(args.onNextUnseen).toHaveBeenCalledOnce();
	},
};

export const OutdatedOnly: Story = {
	name: "바뀜만",
	args: { unseen: 0 },
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole("button", { name: /확인 안 한 곳/ })).toBeNull();
	},
};

export const UnseenOnly: Story = {
	name: "미확인만",
	args: { outdated: 0, unseen: 12 },
};

export const Many: Story = {
	name: "99곳 넘음",
	args: { outdated: 140, unseen: 99 },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: /원문 바뀜/ })).toHaveTextContent("바뀜 99+");
		await expect(canvas.getByRole("button", { name: /확인 안 한 곳/ })).toHaveTextContent("미확인 99");
	},
};

export const AllDone: Story = {
	name: "모두 확인 · 그리지 않음",
	args: { outdated: 0, unseen: 0 },
	play: async ({ canvas }) => {
		await expect(canvas.getByTestId("summary")).toBeEmptyDOMElement();
	},
};
