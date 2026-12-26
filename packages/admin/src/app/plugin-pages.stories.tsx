import { Button, PageHeader, PageShell } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryHistory, type RouterHistory } from "@tanstack/react-router";
import { BarChart3, Inbox, Puzzle } from "lucide-react";
import { useState } from "react";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import { type AdminPlugin, type AdminPluginPageProps, defineAdminPlugin } from "../entities/plugin/plugin.ts";
import { conversationOf } from "../fixtures/conversation.ts";
import { mdxPlugin } from "../fixtures/plugins.tsx";
import { AdminClientError } from "../shared/api/client.ts";
import { createMemoryClient, type MemoryClient } from "../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../shared/api/provider.tsx";
import { MontiAdminApp } from "./monti-admin.tsx";

// `app/` 플러그인 페이지 라우팅 · 사이드바 · 오류 격리 · 인증 만료 스토리 (`ADM-APP-11`~`16`).

configure({ asyncUtilTimeout: 5000 });

function ignoreCaughtError(...expectedMessages: string[]) {
	return {
		react: {
			rootOptions: {
				onCaughtError(error: unknown) {
					if (error instanceof Error && expectedMessages.includes(error.message)) return;
					console.error(error);
				},
			},
		},
	};
}

interface HostProps {
	initialEntries: string[];
	plugins: readonly AdminPlugin[];
	client?: MemoryClient;
	onHistory?: (history: RouterHistory) => void;
}

function PluginAppHost({ initialEntries, plugins, client: providedClient, onHistory }: HostProps) {
	const [state] = useState(() => {
		const history = createMemoryHistory({ initialEntries });
		onHistory?.(history);
		return {
			history,
			client: providedClient ?? createMemoryClient(),
			queryClient: createAdminQueryClient(),
			script: conversationOf("default"),
		};
	});
	return (
		<MontiAdminApp
			client={state.client}
			queryClient={state.queryClient}
			script={state.script}
			history={state.history}
			plugins={plugins}
		/>
	);
}

const meta = {
	title: "Tests/App/PluginPages",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const sidebar = () => within(document.querySelector('[data-slot="sidebar"]') as HTMLElement);
const statusBar = () => within(document.querySelector('[data-slot="status-bar"]') as HTMLElement);

function InboxPageView() {
	return (
		<PageShell flushBottom header={<PageHeader title="받은함" />}>
			<p className="m-0 pt-4">받은함 본문</p>
		</PageShell>
	);
}

function AnalyticsPageView() {
	return (
		<PageShell flushBottom header={<PageHeader title="통계" />}>
			<p className="m-0 pt-4">통계 본문</p>
		</PageShell>
	);
}

const inboxPlugin = defineAdminPlugin({
	name: "inbox",
	pages: [{ id: "list", label: "받은함", icon: Inbox, useBadge: () => 3, Component: InboxPageView }],
});

const analyticsPlugin = defineAdminPlugin({
	name: "analytics",
	pages: [{ id: "overview", label: "통계", icon: BarChart3, useBadge: () => 0, Component: AnalyticsPageView }],
});

const FIRST_POST_ID =
	createMemoryClient()
		.getSnapshot()
		.entries.find((entry) => entry.collection === "posts")?.id ?? "";

let app11History: RouterHistory | null = null;
export const OpensSidebarPluginPage: Story = {
	name: "ADM-APP-11 사이드바의 플러그인 페이지를 누르면 해당 화면이 열리고 사이드바 항목이 활성화된다",
	render: () => {
		app11History = null;
		return (
			<PluginAppHost
				initialEntries={[`/c/posts/${FIRST_POST_ID}`]}
				plugins={[inboxPlugin, analyticsPlugin, mdxPlugin]}
				onHistory={(history) => {
					app11History = history;
				}}
			/>
		);
	},
	play: async () => {
		await statusBar().findByRole("button", { name: "MDX" });
		const inboxButton = await sidebar().findByRole("button", { name: /^받은함/ });
		const analyticsButton = sidebar().getByRole("button", { name: /^통계/ });
		const allLabels = sidebar()
			.getAllByRole("button")
			.map((button) => button.textContent ?? "");
		// ADM-APP-11.1
		expect(allLabels.indexOf(inboxButton.textContent ?? "")).toBeLessThan(
			allLabels.indexOf(analyticsButton.textContent ?? ""),
		);
		// ADM-APP-11.2
		expect([inboxButton.textContent, analyticsButton.textContent]).toEqual(["받은함3", "통계"]);

		await userEvent.click(inboxButton);
		// ADM-APP-11.3
		await waitFor(() => expect(app11History?.location.pathname).toBe("/p/inbox/list"));
		// ADM-APP-11.4
		expect(await screen.findByText("받은함 본문")).toBeVisible();
		// ADM-APP-11.5
		expect([inboxButton.getAttribute("aria-current"), analyticsButton.getAttribute("aria-current")]).toEqual([
			"page",
			null,
		]);
		// ADM-APP-11.6
		await waitFor(() => expect(statusBar().queryByRole("button", { name: "MDX" })).toBeNull());
	},
};

let app12History: RouterHistory | null = null;
export const UnknownPluginPageFallback: Story = {
	name: "ADM-APP-12 없는 플러그인 주소로 들어가면 안내 화면을 보여 주고 이전 화면의 상태 줄 도구를 숨긴다",
	render: () => {
		app12History = null;
		return (
			<PluginAppHost
				initialEntries={[`/c/posts/${FIRST_POST_ID}`]}
				plugins={[mdxPlugin]}
				onHistory={(history) => {
					app12History = history;
				}}
			/>
		);
	},
	play: async () => {
		await statusBar().findByRole("button", { name: "MDX" });
		app12History?.push("/p/unknown/missing");
		// ADM-APP-12.2
		expect(await screen.findByText("페이지를 찾을 수 없어요")).toBeVisible();
		// ADM-APP-12.1
		expect(sidebar().getByRole("button", { name: /^미디어/ })).toBeVisible();
		// ADM-APP-12.3
		await waitFor(() => expect(statusBar().queryByRole("button", { name: "MDX" })).toBeNull());
	},
};

let pageRecovered = false;
function RecoverablePageView() {
	if (!pageRecovered) throw new Error("EXPECTED_PAGE_ERROR");
	return (
		<PageShell flushBottom header={<PageHeader title="복구된 화면" />}>
			<p className="m-0 pt-4">복구된 페이지 본문</p>
		</PageShell>
	);
}

const brokenRecoverablePlugin = defineAdminPlugin({
	name: "broken",
	pages: [
		{
			id: "view",
			label: "오류 페이지",
			icon: Puzzle,
			useBadge() {
				throw new Error("EXPECTED_SIDEBAR_BADGE_ERROR");
			},
			Component: RecoverablePageView,
		},
	],
});

export const IsolatesPageErrorsAndRecovers: Story = {
	name: "ADM-APP-13 플러그인 페이지의 배지나 본문에서 오류가 나도 다른 메뉴는 유지되고 다시 시도로 복구된다",
	parameters: ignoreCaughtError("EXPECTED_SIDEBAR_BADGE_ERROR", "EXPECTED_PAGE_ERROR"),
	render: () => {
		pageRecovered = false;
		return <PluginAppHost initialEntries={["/c/posts"]} plugins={[brokenRecoverablePlugin]} />;
	},
	play: async () => {
		const brokenButton = await sidebar().findByRole("button", { name: "오류 페이지" });
		await userEvent.click(brokenButton);
		// ADM-APP-13.3
		expect(await screen.findByText("화면을 열지 못했어요")).toBeVisible();
		// ADM-APP-13.1
		expect(sidebar().getByRole("button", { name: "오류 페이지" }).textContent).toBe("오류 페이지");
		// ADM-APP-13.2
		expect(sidebar().getByRole("button", { name: /^미디어/ })).toBeVisible();
		pageRecovered = true;
		await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
		// ADM-APP-13.4
		expect(await screen.findByText("복구된 페이지 본문")).toBeVisible();
	},
};

function UnauthorizedTriggerPage({ api }: AdminPluginPageProps) {
	return (
		<PageShell flushBottom header={<PageHeader title="받은함" />}>
			<div className="pt-4">
				<Button
					variant="primary"
					onClick={() => {
						void api
							.resource<{ list(): Promise<unknown> }>("inbox")
							.list()
							.catch(() => undefined);
					}}
				>
					새로 고침
				</Button>
			</div>
		</PageShell>
	);
}

const authCheckPlugin = defineAdminPlugin({
	name: "inbox",
	pages: [{ id: "list", label: "받은함", icon: Inbox, Component: UnauthorizedTriggerPage }],
});

let app14History: RouterHistory | null = null;
let app14SessionCalls = 0;
export const RedirectsOnPluginUnauthorized: Story = {
	name: "ADM-APP-14 플러그인 화면을 쓰다 로그인이 만료되면 로그인 화면으로 이동한다",
	render: () => {
		app14History = null;
		app14SessionCalls = 0;
		let expired = false;
		const client = createMemoryClient({
			pluginHandlers: {
				inbox: {
					list: {
						kind: "read",
						handle: () => {
							expired = true;
							throw new AdminClientError("UNAUTHORIZED", "세션 만료");
						},
					},
				},
			},
		});
		const origSessionGet = client.session.get;
		client.session.get = async () => {
			app14SessionCalls += 1;
			if (expired) return { admin: null };
			return origSessionGet();
		};
		return (
			<PluginAppHost
				initialEntries={["/p/inbox/list"]}
				plugins={[authCheckPlugin]}
				client={client}
				onHistory={(history) => {
					app14History = history;
				}}
			/>
		);
	},
	play: async () => {
		const refreshButton = await screen.findByRole("button", { name: "새로 고침" });
		const callsBefore = app14SessionCalls;
		await userEvent.click(refreshButton);
		// ADM-APP-14.1
		await waitFor(() => expect(app14SessionCalls).toBeGreaterThan(callsBefore));
		// ADM-APP-14.2
		await waitFor(() =>
			expect([app14History?.location.pathname, app14History?.location.search]).toEqual([
				"/sign-in",
				"?next=%2Fp%2Finbox%2Flist",
			]),
		);
	},
};

function AlwaysBrokenPage(): never {
	throw new Error("EXPECTED_ALWAYS_BROKEN");
}

const samePluginTwoPages = defineAdminPlugin({
	name: "broken",
	pages: [
		{ id: "view", label: "고장 화면", Component: AlwaysBrokenPage },
		{
			id: "ok",
			label: "정상 화면",
			Component: () => (
				<PageShell flushBottom header={<PageHeader title="정상 화면" />}>
					<p className="m-0 pt-4">같은 플러그인 정상 본문</p>
				</PageShell>
			),
		},
	],
});

export const ResetsBoundaryWithinSamePlugin: Story = {
	name: "ADM-APP-15 오류가 난 플러그인 페이지에서 같은 플러그인의 다른 페이지로 옮기면 새 페이지가 정상 표시된다",
	parameters: ignoreCaughtError("EXPECTED_ALWAYS_BROKEN"),
	render: () => <PluginAppHost initialEntries={["/p/broken/view"]} plugins={[samePluginTwoPages]} />,
	play: async () => {
		await screen.findByText("화면을 열지 못했어요");
		await userEvent.click(sidebar().getByRole("button", { name: "정상 화면" }));
		// ADM-APP-15.1
		await waitFor(() => expect(screen.queryByText("화면을 열지 못했어요")).toBeNull());
		// ADM-APP-15.2
		expect(await screen.findByText("같은 플러그인 정상 본문")).toBeVisible();
	},
};

const brokenSinglePage = defineAdminPlugin({
	name: "broken",
	pages: [{ id: "view", label: "고장 화면", Component: AlwaysBrokenPage }],
});

const otherSameIdPlugin = defineAdminPlugin({
	name: "other",
	pages: [
		{
			id: "view",
			label: "다른 플러그인 화면",
			Component: () => (
				<PageShell flushBottom header={<PageHeader title="다른 플러그인 화면" />}>
					<p className="m-0 pt-4">다른 플러그인 정상 본문</p>
				</PageShell>
			),
		},
	],
});

export const ResetsBoundaryAcrossSamePageId: Story = {
	name: "ADM-APP-16 오류가 난 플러그인 페이지에서 같은 페이지 ID를 쓰는 다른 플러그인으로 옮기면 새 페이지가 정상 표시된다",
	parameters: ignoreCaughtError("EXPECTED_ALWAYS_BROKEN"),
	render: () => <PluginAppHost initialEntries={["/p/broken/view"]} plugins={[brokenSinglePage, otherSameIdPlugin]} />,
	play: async () => {
		await screen.findByText("화면을 열지 못했어요");
		await userEvent.click(sidebar().getByRole("button", { name: "다른 플러그인 화면" }));
		// ADM-APP-16.1
		await waitFor(() => expect(screen.queryByText("화면을 열지 못했어요")).toBeNull());
		// ADM-APP-16.2
		expect(await screen.findByText("다른 플러그인 정상 본문")).toBeVisible();
	},
};

export const HandlesMalformedPercentEncodedPath: Story = {
	name: "회귀: 잘못 인코딩된 플러그인 경로로 들어가도 URIError로 깨지지 않고 안내 화면을 보여 준다",
	render: () => <PluginAppHost initialEntries={["/p/%E0%A4%A/x"]} plugins={[inboxPlugin]} />,
	play: async () => {
		expect(await screen.findByText("페이지를 찾을 수 없어요")).toBeVisible();
		expect(sidebar().getByRole("button", { name: /^미디어/ })).toBeVisible();
	},
};
