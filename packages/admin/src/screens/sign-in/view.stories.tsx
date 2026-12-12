import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { SignInView } from "./view.tsx";

/** 로그인 화면의 상태들: 처음, 보내는 중, 틀린 비밀번호, 잠김, 그 밖의 실패, 긴 사이트 이름. */
const meta = {
	title: "Screens/Sign in",
	component: SignInView,
	args: { siteName: "Monti 블로그", onSubmit: fn() },
} satisfies Meta<typeof SignInView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const First: Story = {
	name: "처음",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.type(canvas.getByLabelText("이메일"), "admin@example.dev");
		await userEvent.type(canvas.getByLabelText("비밀번호"), "secret");
		await userEvent.click(canvas.getByRole("button", { name: "로그인" }));
		await expect(args.onSubmit).toHaveBeenCalledWith({ email: "admin@example.dev", password: "secret" });
	},
};
export const Pending: Story = { name: "보내는 중", args: { pending: true } };
export const WrongCredentials: Story = { name: "틀린 비밀번호", args: { error: "credentials" } };
export const Locked: Story = { name: "잠김", args: { error: "credentials", locked: true } };
export const OtherFailure: Story = { name: "그 밖의 실패", args: { error: "other" } };
export const LongSiteName: Story = {
	name: "긴 사이트 이름",
	args: { siteName: "아주 긴 이름의 사이트라서 제목이 두 줄로 넘어가는 Monti 블로그" },
};
