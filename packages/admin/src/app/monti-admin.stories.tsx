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

export const CollectionList: Story = {
	name: "글 목록",
	args: { hash: "#/c/posts" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		await waitFor(() => expect(canvas.getByText("API 키 넣기")).toBeVisible());
		const collapse = canvas.getByRole("button", { name: "사이드바 접기" });
		await userEvent.click(collapse);
		await waitFor(() => expect(canvasElement.querySelector('[data-slot="sidebar"]')).toBeNull());
		await userEvent.click(canvas.getByRole("button", { name: "사이드바 열기 · ⌘B" }));
		await waitFor(() => expect(canvasElement.querySelector('[data-slot="sidebar"]')).not.toBeNull());
	},
};

export const SignInLockout: Story = {
	name: "로그인 잠금",
	args: { hash: "#/sign-in" },
	play: async ({ canvas, userEvent }) => {
		const pw = await canvas.findByLabelText("비밀번호");
		const submit = canvas.getByRole("button", { name: "로그인" });
		await userEvent.type(pw, "wrong");
		for (let i = 0; i < 3; i++) {
			await userEvent.click(submit);
		}
		await waitFor(() => expect(canvas.getByText("1분 뒤에 다시 시도해 주세요.")).toBeVisible());
		await expect(submit).toBeDisabled();
	},
};

export const TrashRestore: Story = {
	name: "휴지통 복원",
	args: { hash: "#/trash" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		const item = await canvas.findByRole("button", { name: "old-notice" });
		await userEvent.click(item);
		await waitFor(() => expect(canvasElement.querySelector('[data-slot="floating-panel"]')).not.toBeNull());
		const panel = canvasElement.querySelector('[data-slot="floating-panel"]') as HTMLElement;
		const restore = [...panel.querySelectorAll("button")].find((btn) => btn.textContent?.includes("복원"));
		expect(restore).toBeDefined();
		if (restore) await userEvent.click(restore);
		await waitFor(() => expect(canvas.getByText(/1개를 복원했어요/)).toBeVisible());
	},
};
