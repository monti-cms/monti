import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { withMotion } from "../stories/reduced-motion.ts";
import { MontiSignInMascot } from "./monti-sign-in-mascot.tsx";

const meta = {
	title: "Components/Brand/MontiSignInMascot",
	beforeEach: withMotion,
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
		await waitFor(() => expect(canvasElement.querySelector("[data-id='body']")).not.toBeNull());
		await expect(canvasElement.querySelector("[data-slot='monti-sign-in-mascot']")).toBeVisible();
	},
};

export const Closed: Story = {
	name: "비밀번호 가림 · 눈 감음",
	args: { look: { kind: "closed" } },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(canvasElement.querySelector("[data-id='pupilL']")?.getAttribute("opacity")).toBe("0"));
		await expect(canvasElement.querySelector("[data-id='pupilR']")?.getAttribute("opacity")).toBe("0");
	},
};

export const Peek: Story = {
	name: "비밀번호 보기 · 오른눈 살짝 뜨기",
	args: { look: { kind: "peek", ratio: 0.65 } },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(canvasElement.querySelector("[data-id='pupilL']")?.getAttribute("opacity")).toBe("0"));
		await waitFor(() =>
			expect(Number(canvasElement.querySelector("[data-id='pupilR']")?.getAttribute("opacity") ?? "0")).toBeGreaterThan(
				0,
			),
		);
	},
};

export const Failed: Story = {
	name: "실패 · 철푸덕",
	args: { outcome: { kind: "failed", id: 1 } },
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(canvasElement.querySelector("[data-id='body']")?.getAttribute("d")).toBeTruthy());
	},
};
