import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { PreviewBanner } from "./preview-bar.tsx";

const meta = {
	title: "Components/Feedback/PreviewBanner",
	component: PreviewBanner,
	args: { label: "초안 미리보기", exitLabel: "미리보기 끝내기", exitHref: "/api/preview/exit" },
	parameters: { layout: "fullscreen", a11y: { test: "error" } },
	decorators: [
		(Story) => (
			<div className="h-40">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof PreviewBanner>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Light: Story = {
	name: "밝게",
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByText("초안 미리보기")).toBeVisible();
		await expect(canvas.getByRole("link", { name: "미리보기 끝내기" })).toHaveAttribute("href", "/api/preview/exit");
		const banner = canvasElement.querySelector('[data-slot="preview-banner"]') as HTMLElement;
		await expect(getComputedStyle(banner).position).toBe("fixed");
		await expect(Math.round(window.innerHeight - banner.getBoundingClientRect().bottom)).toBe(16);
	},
};

export const Dark: Story = {
	name: "어둡게",
	globals: { theme: "dark" },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("link", { name: "미리보기 끝내기" })).toBeVisible();
	},
};
