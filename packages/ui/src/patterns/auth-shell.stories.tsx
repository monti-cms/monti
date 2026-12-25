import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Button, Field, Input, MontiEyes, SecretInput } from "../foundation.ts";
import { AuthShell } from "./auth-shell.tsx";
import { Banner } from "./banner.tsx";

const meta = {
	title: "Components/Layout/AuthShell",
	component: AuthShell,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="flex h-dvh">
				<Story />
			</div>
		),
	],
	args: {
		mark: <MontiEyes size="md" />,
		title: "Monti",
	},
} satisfies Meta<typeof AuthShell>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	args: {
		children: (
			<form className="flex flex-col gap-4" noValidate>
				<Field label="이메일">
					<Input type="email" placeholder="admin@example.com" />
				</Field>
				<Field label="비밀번호">
					<SecretInput />
				</Field>
				<Button variant="primary" type="submit">
					로그인
				</Button>
			</form>
		),
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("heading", { name: "Monti" })).toBeVisible();
		await expect(canvas.getByRole("button", { name: "로그인" })).toBeVisible();
	},
};

export const WithError: Story = {
	name: "오류 배너 포함",
	args: {
		children: (
			<form className="flex flex-col gap-4" noValidate>
				<Banner tone="error">이메일 또는 비밀번호가 맞지 않아요.</Banner>
				<Field label="이메일">
					<Input type="email" defaultValue="admin@example.com" />
				</Field>
				<Field label="비밀번호">
					<SecretInput />
				</Field>
				<Button variant="primary" type="submit">
					로그인
				</Button>
			</form>
		),
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("alert")).toHaveTextContent("이메일 또는 비밀번호가 맞지 않아요.");
	},
};
