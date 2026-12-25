import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor } from "storybook/test";
import { type AdminAt, catalogDefaults } from "./admin-story-host.tsx";

const meta = {
	title: "Catalog/SignIn",
	...catalogDefaults,
} satisfies Meta<typeof AdminAt>;
export default meta;

type Story = StoryObj<typeof meta>;

export const DefaultSignIn: Story = {
	name: "기본 로그인",
	args: { hash: "#/sign-in", signedOut: true },
	play: async ({ canvas }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: "Monti" })).toBeVisible(), { timeout: 5000 });
		await expect(canvas.getByRole("button", { name: "로그인" })).toBeVisible();
	},
};

export const SignInNavigatesToNextRoute: Story = {
	name: "회귀: 라우터 연동 로그인 시 next 경로로 이동해 화면을 연다",
	args: { hash: "#/sign-in?next=%2Fmedia", signedOut: true },
	play: async ({ canvas }) => {
		const emailInput = await canvas.findByLabelText("이메일");
		const passwordInput = canvas.getByLabelText("비밀번호");
		await userEvent.type(emailInput, "admin@example.dev");
		await userEvent.type(passwordInput, "pw{Enter}");
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible(), { timeout: 5000 });
	},
};
