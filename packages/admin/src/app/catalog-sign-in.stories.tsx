import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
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
