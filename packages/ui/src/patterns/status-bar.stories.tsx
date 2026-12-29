import type { Meta, StoryObj } from "@storybook/react-vite";
import { Rocket } from "lucide-react";
import { expect, fn } from "storybook/test";
import { StatusDot } from "../primitives/status-dot.tsx";
import { LocaleMenu } from "./locale-menu.tsx";
import { MontiLauncher } from "./monti-launcher.tsx";
import { StatusBar, StatusBarButton } from "./status-bar.tsx";

const locales = [
	{ code: "ko", name: "한국어" },
	{ code: "en", name: "English" },
];

const meta = {
	title: "Components/Layout/StatusBar",
	component: StatusBar,
	args: { start: <LocaleMenu scope="site" locales={locales} value="ko" onValueChange={fn()} /> },
} satisfies Meta<typeof StatusBar>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본 · 40px 줄과 왼쪽 언어 메뉴",
	play: async ({ canvas, canvasElement }) => {
		const bar = canvasElement.querySelector('[data-slot="status-bar"]') as HTMLElement;
		await expect(bar.offsetHeight).toBe(40);
		await expect(canvas.getByRole("button", { name: "언어: 한국어" })).toBeVisible();
	},
};

/** 언어 메뉴 옆에서는 6px만 두고, 언어 메뉴가 없으면 그 글자 자리(10px)에서 시작한다. */
export const WithStatus: Story = {
	name: "왼쪽 발행 상태 · 언어 메뉴 옆과 혼자",
	render: (args) => (
		<>
			<StatusBar
				start={
					<>
						{args.start}
						<StatusDot status="changed" />
					</>
				}
			/>
			<StatusBar start={<StatusDot status="draft" />} />
		</>
	),
	play: async ({ canvasElement }) => {
		const paddings = [...canvasElement.querySelectorAll('[data-slot="status"]')].map((status) => {
			const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(status);
			return [paddingInlineStart, paddingInlineEnd];
		});
		await expect(paddings).toEqual([
			["6px", "6px"],
			["10px", "6px"],
		]);
	},
};

export const WithButtons: Story = {
	name: "오른쪽 단추 · 개수 배지와 눌린 상태",
	args: {
		plugins: (
			<>
				<StatusBarButton icon={Rocket} label="배포" badgeCount={2} active />
				<StatusBarButton label="확인할 일" badgeCount={120} badgeTone="warning" />
			</>
		),
		assistant: <MontiLauncher onClick={fn()} />,
	},
	play: async ({ canvas }) => {
		const locale = canvas.getByRole("button", { name: "언어: 한국어" });
		const deploy = canvas.getByRole("button", { name: "배포 2" });
		await expect(deploy.offsetHeight).toBe(32);
		await expect(getComputedStyle(deploy).paddingInlineEnd).toBe(getComputedStyle(locale).paddingInlineStart);
		await expect(deploy).toHaveAttribute("aria-pressed", "true");
		await expect(canvas.getByRole("button", { name: "확인할 일 99+" })).toHaveAttribute("aria-pressed", "false");
	},
};

export const DraggingButton: Story = {
	name: "끌어 옮기는 중인 단추",
	args: { plugins: <StatusBarButton label="SEO" dragging /> },
	play: async ({ canvas }) => {
		const button = canvas.getByRole("button", { name: "SEO" });
		await expect(getComputedStyle(button).opacity).toBe("0.4");
	},
};
