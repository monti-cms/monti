import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { configure, expect, userEvent, waitFor } from "storybook/test";
import { isHeaderLocked, READ_ONLY } from "../../../fixtures/story-actions.ts";
import { createPendingGate } from "../../../fixtures/story-helpers.ts";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { SETTINGS_PREFIX } from "../../../shared/settings/keys.ts";
import { SettingsStoryHost } from "./settings-story-host.tsx";

// 설정 > 관리자 탭(화면 모드 · 화면 언어 · 계정 로그아웃) 스토리 (`ADM-SET-12`, `16`, `25..26`, `35`).

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/SettingsAdmin",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
		document.documentElement.removeAttribute("data-theme");
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const AdmSet12: Story = {
	name: "ADM-SET-12 관리자 탭에서 화면 모드를 바꾸면 운영 서버에서도 읽기 전용 배지 없이 개인 설정에 저장되고 문서 테마에 즉시 적용된다",
	render: () => {
		const [client] = useState(() => createMemoryClient({ dev: false }));
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} client={client} />;
	},
	play: async ({ canvas }) => {
		const darkRadio = await canvas.findByRole("radio", { name: "어둡게" });
		// ADM-SET-12.1
		expect([isHeaderLocked(canvas), canvas.queryByRole("img", READ_ONLY)]).toEqual([true, null]);
		await userEvent.click(darkRadio);
		// ADM-SET-12.1
		await waitFor(() =>
			expect(JSON.parse(localStorage.getItem(`${SETTINGS_PREFIX}screenMode`) ?? "null")).toBe("dark"),
		);
		// ADM-SET-12.2
		await waitFor(() => expect(document.documentElement.getAttribute("data-theme")).toBe("dark"));
	},
};

export const AdmSet35: Story = {
	name: "ADM-SET-35 관리자 탭에서 화면 언어를 바꾸면 개인 설정에 저장되고 화면 라벨이 즉시 전환된다",
	render: () => <SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} />,
	play: async ({ canvas }) => {
		const enRadio = await canvas.findByRole("radio", { name: "English" });
		await userEvent.click(enRadio);
		// ADM-SET-35.1
		await waitFor(() => expect(JSON.parse(localStorage.getItem(`${SETTINGS_PREFIX}language`) ?? "null")).toBe("en"));
		// ADM-SET-35.2
		await waitFor(() =>
			expect([
				canvas.getByRole("heading", { name: "Settings" }).textContent,
				canvas.getAllByRole("tab").map((tab) => tab.textContent?.trim()),
			]).toEqual(["Settings", ["Site", "Languages", "Collections", "Admin"]]),
		);
	},
};

let set16DeleteCalls = 0;
export const AdmSet16: Story = {
	name: "ADM-SET-16 관리자 탭에서 로그인한 계정 이메일을 표시하고 로그아웃을 누르면 세션을 종료한다",
	render: () => {
		const [client] = useState(() => {
			set16DeleteCalls = 0;
			const base = createMemoryClient();
			const origDelete = base.session.delete;
			base.session.delete = async () => {
				set16DeleteCalls += 1;
				return origDelete();
			};
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} client={client} />;
	},
	play: async ({ canvas }) => {
		// ADM-SET-16.1
		expect(await canvas.findByText("admin@example.dev")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "로그아웃" }));
		// ADM-SET-16.2
		await waitFor(() => expect(set16DeleteCalls).toBe(1));
	},
};

export const AdmSet25: Story = {
	name: "ADM-SET-25 로그아웃 요청이 실패하면 오류 안내를 표시하고 현재 화면을 유지한다",
	render: () => {
		const [client] = useState(() => createMemoryClient({ failOn: { "session.delete": "INTERNAL_ERROR" } }));
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("admin@example.dev");
		await userEvent.click(canvas.getByRole("button", { name: "로그아웃" }));
		// ADM-SET-25.1
		expect(await canvas.findByText("서버에 닿지 못했어요. 다시 시도해 주세요.")).toBeVisible();
		// ADM-SET-25.2
		expect(canvas.getByText("admin@example.dev")).toBeVisible();
	},
};

let set26Calls = 0;
let set26Release: (() => void) | null = null;
export const AdmSet26: Story = {
	name: "ADM-SET-26 로그아웃 요청이 진행 중일 때 버튼을 다시 눌러도 요청이 한 번만 나간다",
	render: () => {
		const [client] = useState(() => {
			set26Calls = 0;
			const gate = createPendingGate();
			set26Release = gate.release;
			const base = createMemoryClient();
			const origDelete = base.session.delete;
			base.session.delete = async () => {
				set26Calls += 1;
				await gate.wait();
				return origDelete();
			};
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("admin@example.dev");
		const signOutButton = canvas.getByRole("button", { name: "로그아웃" });
		await userEvent.click(signOutButton);
		// ADM-SET-26.2
		await waitFor(() => expect(signOutButton).toBeDisabled());
		await userEvent.click(signOutButton, { pointerEventsCheck: 0 });
		// ADM-SET-26.1
		expect(set26Calls).toBe(1);
		set26Release?.();
		await canvas.findByText("admin@example.dev");
	},
};

const LONG_EMAIL = `${"very-long-account-name".repeat(8)}@example.dev`;
export const RegressionLongEmail: Story = {
	name: "회귀: 좁은 창에서 긴 계정 이메일은 끝을 줄이고 로그아웃은 줄 안에 온전히 남는다",
	globals: { viewport: { value: "narrow" } },
	parameters: { viewport: { options: { narrow: { name: "900×800", styles: { width: "900px", height: "800px" } } } } },
	render: () => {
		const [client] = useState(() => {
			const base = createMemoryClient();
			const get = base.session.get;
			base.session.get = async () => {
				const session = await get();
				return { ...session, admin: { ...session.admin, email: LONG_EMAIL } } as typeof session;
			};
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} client={client} />;
	},
	play: async ({ canvas }) => {
		const email = await canvas.findByText(LONG_EMAIL);
		const row = email.closest('[data-slot="settings-row"]') as HTMLElement;
		const signOutButton = canvas.getByRole("button", { name: "로그아웃" });
		expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
		expect(signOutButton.scrollWidth).toBeLessThanOrEqual(signOutButton.clientWidth);
		expect(signOutButton.getBoundingClientRect().right).toBe(row.getBoundingClientRect().right);
	},
};
