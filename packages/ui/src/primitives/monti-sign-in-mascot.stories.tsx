import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { MontiSignInMascot } from "./monti-sign-in-mascot.tsx";

const meta = {
	title: "Components/Brand/MontiSignInMascot",
	component: MontiSignInMascot,
	args: {
		look: { kind: "idle" },
		outcome: null,
	},
} satisfies Meta<typeof MontiSignInMascot>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Idle: Story = {
	name: "기본",
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector("[data-slot='monti-sign-in-mascot']")).toBeVisible();
	},
};

export const Closed: Story = {
	name: "비밀번호 가림 · 눈 감음",
	args: { look: { kind: "closed" } },
};

export const Peek: Story = {
	name: "비밀번호 보기 · 오른눈 살짝 뜨기",
	args: { look: { kind: "peek", x: 300, y: 260 } },
};

export const Failed: Story = {
	name: "실패 · 철푸덕",
	args: { outcome: { kind: "failed", id: 1 } },
};
