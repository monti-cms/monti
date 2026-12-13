import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { MontiAdmin } from "./monti-admin.tsx";

function AdminAt({ hash }: { hash: string }) {
	localStorage.clear();
	window.location.hash = hash;
	return <MontiAdmin key={hash} />;
}

const meta = {
	title: "App/MontiAdmin",
	component: AdminAt,
	parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AdminAt>;
export default meta;

type Story = StoryObj<typeof meta>;

export const AppShell: Story = {
	name: "앱 껍데기 · 사이드바 토글",
	args: { hash: "#/c/posts" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^글/ })).toBeVisible());
		const collapse = canvas.getByRole("button", { name: "사이드바 접기" });
		await userEvent.click(collapse);
		await waitFor(() => expect(canvasElement.querySelector('[data-slot="sidebar"]')).toBeNull());
		await userEvent.click(canvas.getByRole("button", { name: "사이드바 열기 · ⌘B" }));
		await waitFor(() => expect(canvasElement.querySelector('[data-slot="sidebar"]')).not.toBeNull());
	},
};
