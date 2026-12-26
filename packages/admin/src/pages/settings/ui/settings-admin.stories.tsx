import type { Meta, StoryObj } from "@storybook/react-vite";
import { Rocket, Search } from "lucide-react";
import { useState } from "react";
import { configure, expect, userEvent, waitFor, within } from "storybook/test";
import { defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { createPendingGate } from "../../../fixtures/story-helpers.ts";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { SETTINGS_PREFIX } from "../../../shared/settings/keys.ts";
import { writePref } from "../../../shared/settings/prefs.ts";
import { SettingsStoryHost } from "./settings-story-host.tsx";

// 설정 > 관리자 탭(화면 모드 · 화면 언어 · 상태 줄 도구 · 계정 로그아웃) 스토리 (`ADM-SET-12..16`, `25..26`, `35`).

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

const statusBarPlugins = [
	defineAdminPlugin({
		name: "deploy",
		statusBar: [{ id: "main", icon: Rocket, label: "배포", Popup: () => <p className="m-0">배포 팝업 내용</p> }],
	}),
	defineAdminPlugin({
		name: "seo",
		statusBar: [{ id: "main", icon: Search, label: "SEO", Popup: () => <p className="m-0">SEO 팝업 내용</p> }],
	}),
];

const statusBar = () => within(document.querySelector('[data-slot="status-bar"]') as HTMLElement);

export const AdmSet12: Story = {
	name: "ADM-SET-12 관리자 탭에서 화면 모드를 바꾸면 개인 설정에 저장되고 문서 테마에 즉시 적용된다",
	render: () => <SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} />,
	play: async ({ canvas }) => {
		const darkRadio = await canvas.findByRole("radio", { name: "어둡게" });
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

export const AdmSet13: Story = {
	name: "ADM-SET-13 관리자 탭에서 상태 줄 도구의 순서를 옮기면 저장값과 실제 상태 줄 단추 순서가 즉시 바뀐다",
	render: () => (
		<SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} plugins={statusBarPlugins} withStatusBar />
	),
	play: async ({ canvas, canvasElement }) => {
		const moveUpSeo = await canvas.findByRole("button", { name: "SEO 위로" });
		await userEvent.click(moveUpSeo);
		// ADM-SET-13.1
		await waitFor(() =>
			expect(JSON.parse(localStorage.getItem(`${SETTINGS_PREFIX}statusBarTools`) ?? "{}").order).toEqual([
				"seo:main",
				"deploy:main",
			]),
		);
		const listOrder = [...canvasElement.querySelectorAll('[data-slot="settings-status-bar-tool"]')].map((el) =>
			el.getAttribute("data-tool-key"),
		);
		// ADM-SET-13.2
		expect(listOrder).toEqual(["seo:main", "deploy:main"]);
		const barButtons = statusBar()
			.getAllByRole("button")
			.map((button) => button.textContent?.trim())
			.filter((label) => label === "SEO" || label === "배포");
		// ADM-SET-13.3
		expect(barButtons).toEqual(["SEO", "배포"]);
	},
};

export const AdmSet14: Story = {
	name: "ADM-SET-14 관리자 탭에서 열린 상태 줄 도구를 숨기면 단추와 열린 팝업이 닫히고 다시 켜도 팝업은 닫혀 있다",
	render: () => (
		<SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} plugins={statusBarPlugins} withStatusBar />
	),
	play: async ({ canvas }) => {
		await userEvent.click(await statusBar().findByRole("button", { name: "SEO" }));
		await canvas.findByText("SEO 팝업 내용");
		const seoSwitch = canvas.getByRole("switch", { name: "SEO 보이기" });
		await userEvent.click(seoSwitch);
		// ADM-SET-14.1
		await waitFor(() =>
			expect(JSON.parse(localStorage.getItem(`${SETTINGS_PREFIX}statusBarTools`) ?? "{}").hidden).toEqual(["seo:main"]),
		);
		await waitFor(() => {
			// ADM-SET-14.2
			expect([statusBar().queryByRole("button", { name: "SEO" }), canvas.queryByText("SEO 팝업 내용")]).toEqual([
				null,
				null,
			]);
		});
		await userEvent.click(seoSwitch);
		await waitFor(() => {
			// ADM-SET-14.3
			expect([
				statusBar().getByRole("button", { name: "SEO" }).textContent?.trim(),
				canvas.queryByText("SEO 팝업 내용"),
			]).toEqual(["SEO", null]);
		});
	},
};

export const AdmSet15: Story = {
	name: "ADM-SET-15 관리자 탭에서 상태 줄 도구 초기화를 누르면 저장된 순서와 숨김 설정이 기본값으로 돌아온다",
	render: () => {
		useState(() => {
			writePref("statusBarTools", { order: ["seo:main", "deploy:main"], hidden: ["seo:main"] });
		});
		return (
			<SettingsStoryHost initialTab={{ kind: "builtin", tab: "admin" }} plugins={statusBarPlugins} withStatusBar />
		);
	},
	play: async ({ canvas }) => {
		const resetButton = await canvas.findByRole("button", { name: "기본값으로 되돌리기" });
		await userEvent.click(resetButton);
		// ADM-SET-15.1
		await waitFor(() =>
			expect(JSON.parse(localStorage.getItem(`${SETTINGS_PREFIX}statusBarTools`) ?? "{}")).toEqual({
				order: [],
				hidden: [],
			}),
		);
		await waitFor(() => {
			const barButtons = statusBar()
				.getAllByRole("button")
				.map((button) => button.textContent?.trim())
				.filter((label) => label === "SEO" || label === "배포");
			// ADM-SET-15.2
			expect(barButtons).toEqual(["배포", "SEO"]);
		});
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
