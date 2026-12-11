import type { Meta, StoryObj } from "@storybook/react-vite";
import { SignInView } from "./view.tsx";

/** 로그인 화면의 상태들(reference/login.tsx). */
const meta = {
	title: "Screens/Sign in",
	component: SignInView,
	args: { siteName: "Monti 블로그" },
} satisfies Meta<typeof SignInView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const First: Story = {};
export const Pending: Story = { args: { pending: true } };
export const WrongCredentials: Story = { args: { error: "credentials" } };
export const Locked: Story = { args: { error: "credentials", locked: true } };
export const OtherFailure: Story = { args: { error: "other" } };
export const LongSiteName: Story = {
	args: { siteName: "아주 긴 이름의 사이트라서 제목이 두 줄로 넘어가는 Monti 블로그" },
};
