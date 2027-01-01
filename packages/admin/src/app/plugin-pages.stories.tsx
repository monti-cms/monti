import { Button, PageHeader, PageShell } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, type RouterHistory } from "@tanstack/react-router";
import { BarChart3, Inbox, Puzzle } from "lucide-react";
import { type ReactNode, useState } from "react";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import { type AdminPlugin, type AdminPluginPageProps, defineAdminPlugin } from "../entities/plugin/plugin.ts";
import { useUnsavedGuard } from "../entities/plugin/ui/unsaved-guard.tsx";
import { configQueries } from "../entities/schema/api/queries.ts";
import { sessionQueries } from "../entities/session/api/queries.ts";
import { idOf } from "../fixtures/builders.ts";
import { mdxPlugin } from "../fixtures/plugins.tsx";
import { headerActions, pickLanguage, saveAll } from "../fixtures/story-actions.ts";
import { createPendingGate, ignoreCaughtError } from "../fixtures/story-helpers.ts";
import { AdminClientError } from "../shared/api/client.ts";
import { createMemoryClient, type MemoryClient, memoryTransport } from "../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../shared/api/provider.tsx";
import type { UploadTransport } from "../shared/api/upload-transport.ts";
import { MontiAdminApp } from "./monti-admin.tsx";

// `app/` 플러그인 페이지 · 도구 탭 · 템플릿 편집기 라우팅 스토리 (`ADM-APP-11`~`23`).

configure({ asyncUtilTimeout: 5000 });

const TEMPLATE_FIRST = idOf(5, 1);

interface HostProps {
	initialEntries: string[];
	plugins: readonly AdminPlugin[];
	client?: MemoryClient;
	transport?: UploadTransport;
	onHistory?: (history: RouterHistory) => void;
	onQueryClient?: (queryClient: QueryClient) => void;
}

function PluginAppHost({
	initialEntries,
	plugins,
	client: providedClient,
	transport,
	onHistory,
	onQueryClient,
}: HostProps) {
	const [state] = useState(() => {
		const history = createMemoryHistory({ initialEntries });
		const queryClient = createAdminQueryClient();
		onHistory?.(history);
		onQueryClient?.(queryClient);
		return {
			history,
			client: providedClient ?? createMemoryClient(),
			queryClient,
		};
	});
	return (
		<MontiAdminApp
			client={state.client}
			queryClient={state.queryClient}
			transport={transport}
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

export const RegressionPluginPagesBesideContent: Story = {
	name: "회귀: 플러그인 페이지는 사이드바에서 미디어 바로 아래, 도구 위에 빈틈 없이 이어 선다",
	render: () => (
		<PluginAppHost initialEntries={["/media"]} plugins={[inboxPlugin, analyticsPlugin]} onHistory={() => undefined} />
	),
	play: async () => {
		const names = [/^미디어/, /^받은함/, /^통계/, /^도구/];
		await sidebar().findByRole("button", { name: /^받은함/ });
		const boxes = names.map((name) => sidebar().getByRole("button", { name }).getBoundingClientRect());
		// 한 묶음이라 항목 사이는 모두 2px이다.
		expect(boxes.slice(1).map((box, index) => Math.round(box.top - (boxes[index]?.bottom ?? 0)))).toEqual([2, 2, 2]);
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

function ToolsExportTrigger({ api }: AdminPluginPageProps) {
	return (
		<Button
			variant="primary"
			onClick={() => {
				void api
					.resource<{ export: (input: object) => Promise<unknown> }>("data")
					.export({})
					.catch(() => undefined);
			}}
		>
			내보내기 실행
		</Button>
	);
}

export const AdmApp17: Story = {
	name: "ADM-APP-17 도구 화면의 플러그인 도구 탭을 누르면 해당 주소로 이동하고 사이드바 도구 메뉴가 활성 상태로 유지된다",
	render: () => {
		const [plugin] = useState(() =>
			defineAdminPlugin({
				name: "transfer",
				toolsTabs: [{ id: "data", label: "데이터", Component: () => <p className="m-0">데이터 플러그인 본문</p> }],
			}),
		);
		return (
			<PluginAppHost
				initialEntries={["/tools/keys"]}
				plugins={[plugin]}
				onHistory={(history) => {
					(window as unknown as { __app17History?: RouterHistory }).__app17History = history;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const dataTab = await canvas.findByRole("tab", { name: "데이터" });
		await userEvent.click(dataTab);
		await waitFor(() => {
			// ADM-APP-17.1
			expect((window as unknown as { __app17History?: RouterHistory }).__app17History?.location.pathname).toBe(
				"/tools/transfer/data",
			);
		});
		// ADM-APP-17.2
		expect(await canvas.findByText("데이터 플러그인 본문")).toBeVisible();
		// ADM-APP-17.3
		expect(sidebar().getByRole("button", { name: "도구" })).toHaveAttribute("aria-current", "page");
	},
};

export const AdmApp18: Story = {
	name: "ADM-APP-18 오류가 난 플러그인 도구 탭에서 다른 플러그인 도구 탭으로 옮기면 새 탭이 정상 표시된다",
	parameters: ignoreCaughtError("broken-app-tools-tab"),
	render: () => {
		const [plugins] = useState(() => [
			defineAdminPlugin({
				name: "broken",
				toolsTabs: [
					{
						id: "tab",
						label: "고장 탭",
						Component: () => {
							throw new Error("broken-app-tools-tab");
						},
					},
				],
			}),
			defineAdminPlugin({
				name: "other",
				toolsTabs: [{ id: "tab", label: "정상 탭", Component: () => <p className="m-0">정상 도구 탭 본문</p> }],
			}),
		]);
		return <PluginAppHost initialEntries={["/tools/broken/tab"]} plugins={plugins} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("화면을 열지 못했어요");
		await userEvent.click(canvas.getByRole("tab", { name: "정상 탭" }));
		await waitFor(() => {
			// ADM-APP-18.1
			expect(canvas.queryByText("화면을 열지 못했어요")).toBeNull();
		});
		// ADM-APP-18.2
		expect(await canvas.findByText("정상 도구 탭 본문")).toBeVisible();
	},
};

export const AdmApp19: Story = {
	name: "ADM-APP-19 플러그인 도구 탭에서 로그인이 만료되면 현재 도구 탭 주소를 담아 로그인 화면으로 이동한다",
	render: () => {
		const [state] = useState(() => {
			let sessionGets = 0;
			let expired = false;
			const client = createMemoryClient({
				pluginHandlers: {
					data: {
						export: {
							kind: "read",
							handle: () => {
								expired = true;
								throw new AdminClientError("UNAUTHORIZED", "expired");
							},
						},
					},
				},
			});
			const origSessionGet = client.session.get;
			client.session.get = async () => {
				sessionGets += 1;
				if (expired) return { admin: null };
				return origSessionGet();
			};
			const plugin = defineAdminPlugin({
				name: "transfer",
				toolsTabs: [{ id: "data", label: "데이터", Component: ToolsExportTrigger }],
			});
			return { client, plugin, getSessionGets: () => sessionGets };
		});
		(window as unknown as { __app19SessionGets?: () => number }).__app19SessionGets = state.getSessionGets;
		return (
			<PluginAppHost
				initialEntries={["/tools/transfer/data"]}
				plugins={[state.plugin]}
				client={state.client}
				onHistory={(history) => {
					(window as unknown as { __app19History?: RouterHistory }).__app19History = history;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const btn = await canvas.findByRole("button", { name: "내보내기 실행" });
		const beforeGets = (window as unknown as { __app19SessionGets?: () => number }).__app19SessionGets?.() ?? 0;
		await userEvent.click(btn);
		await waitFor(() => {
			// ADM-APP-19.1
			expect((window as unknown as { __app19SessionGets?: () => number }).__app19SessionGets?.()).toBeGreaterThan(
				beforeGets,
			);
		});
		await waitFor(() => {
			const loc = (window as unknown as { __app19History?: RouterHistory }).__app19History?.location;
			// ADM-APP-19.2
			expect(loc?.pathname).toBe("/sign-in");
			// ADM-APP-19.2
			expect(new URLSearchParams(loc?.search).get("next")).toBe("/tools/transfer/data");
		});
	},
};

export const AdmApp20: Story = {
	name: "ADM-APP-20 도구 화면의 템플릿 목록에서 기존 템플릿 편집 화면을 연다",
	render: () => (
		<PluginAppHost
			initialEntries={["/tools/templates"]}
			plugins={[]}
			onHistory={(history) => {
				(window as unknown as { __app20History?: RouterHistory }).__app20History = history;
			}}
		/>
	),
	play: async ({ canvas }) => {
		await canvas.findByText("공지 틀");
		await userEvent.click(canvas.getByRole("button", { name: "공지 틀 더 보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "편집" }));
		await waitFor(() => {
			// ADM-APP-20.1
			expect((window as unknown as { __app20History?: RouterHistory }).__app20History?.location.pathname).toBe(
				`/tools/templates/${TEMPLATE_FIRST}`,
			);
		});
		// ADM-APP-20.2
		expect(await canvas.findByRole("textbox", { name: "제목" })).toHaveValue("공지 틀");
	},
};

export const AdmApp21: Story = {
	name: "ADM-APP-21 도구 기본 주소나 알 수 없는 1단 도구 주소로 들어가면 API 키 탭으로 이동한다",
	render: () => (
		<PluginAppHost
			initialEntries={["/tools/unknown"]}
			plugins={[]}
			onHistory={(history) => {
				(window as unknown as { __app21History?: RouterHistory }).__app21History = history;
			}}
		/>
	),
	play: async ({ canvas }) => {
		const keysTab = await canvas.findByRole("tab", { name: "API 키" });
		// ADM-APP-21.1
		expect((window as unknown as { __app21History?: RouterHistory }).__app21History?.location.pathname).toBe(
			"/tools/keys",
		);
		// ADM-APP-21.2
		expect(keysTab).toHaveAttribute("aria-selected", "true");
	},
};

export const AdmApp22: Story = {
	name: "ADM-APP-22 없는 플러그인 도구 탭으로 이동하면 도구 탭 줄을 유지한 채 안내 문구를 보여 주고 편집기 상태 줄 도구를 숨긴다",
	render: () => (
		<PluginAppHost
			initialEntries={[`/c/posts/${idOf(1, 1)}`]}
			plugins={[mdxPlugin]}
			onHistory={(history) => {
				(window as unknown as { __app22History?: RouterHistory }).__app22History = history;
			}}
		/>
	),
	play: async ({ canvas }) => {
		await canvas.findByRole("textbox", { name: "본문" });
		await statusBar().findByRole("button", { name: "MDX" });
		(window as unknown as { __app22History?: RouterHistory }).__app22History?.push("/tools/missing/tab");
		// ADM-APP-22.1
		expect(await canvas.findByRole("tab", { name: "API 키" })).toBeVisible();
		// ADM-APP-22.1
		expect(canvas.getByRole("tab", { name: "템플릿" })).toBeVisible();
		// ADM-APP-22.2
		expect(await canvas.findByText("페이지를 찾을 수 없어요")).toBeVisible();
		await waitFor(() => {
			// ADM-APP-22.3
			expect(statusBar().queryByRole("button", { name: "MDX" })).toBeNull();
		});
	},
};

export const AdmApp23: Story = {
	name: "ADM-APP-23 템플릿 편집 화면에서 저장하지 않은 변경이 있을 때 사이드바로 다른 화면에 가려 하면 확인 창이 뜬다",
	render: () => (
		<PluginAppHost
			initialEntries={[`/tools/templates/${TEMPLATE_FIRST}`]}
			plugins={[]}
			onHistory={(history) => {
				(window as unknown as { __app23History?: RouterHistory }).__app23History = history;
			}}
		/>
	),
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(title, " 미저장");
		await userEvent.click(sidebar().getByRole("button", { name: /^미디어/ }));
		await waitFor(() => {
			// ADM-APP-23.1
			expect(screen.getByRole("alertdialog")).toBeVisible();
		});
		// ADM-APP-23.2
		expect((window as unknown as { __app23History?: RouterHistory }).__app23History?.location.pathname).toBe(
			`/tools/templates/${TEMPLATE_FIRST}`,
		);
	},
};

function createGatedTemplateCreateClient() {
	const gate = createPendingGate();
	const client = createMemoryClient();
	const origCreate = client.templates.create;
	client.templates.create = async (input) => {
		await gate.wait();
		return origCreate(input);
	};
	return { client, release: gate.release };
}

export const RegressionCreateTemplateKeepsToastAndMidFlightEdits: Story = {
	name: "회귀: 새 템플릿을 저장해 주소가 교체돼도 완료 토스트와 저장 중 입력한 초안이 유지된다",
	render: () => {
		const [state] = useState(createGatedTemplateCreateClient);
		(window as unknown as { __appRegCreate?: () => void }).__appRegCreate = state.release;
		return (
			<PluginAppHost
				initialEntries={["/tools/templates/new"]}
				plugins={[]}
				client={state.client}
				onHistory={(history) => {
					(window as unknown as { __appRegHistory?: RouterHistory }).__appRegHistory = history;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(title, "새 공지 틀");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		await waitFor(() => expect(canvas.getByRole("button", { name: "저장" })).toBeDisabled());
		await userEvent.type(title, " 이어쓰기");
		(window as unknown as { __appRegCreate?: () => void }).__appRegCreate?.();
		await waitFor(() => {
			const pathname = (window as unknown as { __appRegHistory?: RouterHistory }).__appRegHistory?.location.pathname;
			expect(pathname).toMatch(/^\/tools\/templates\/(?!new$).+/);
		});
		expect(await canvas.findByText("템플릿을 만들었어요")).toBeVisible();
		expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("새 공지 틀 이어쓰기");
	},
};

export const RegressionLateCreateDoesNotClobberNextTemplate: Story = {
	name: "회귀: 새 템플릿 저장 중 나가서 다른 템플릿을 편집할 때 늦은 생성 응답이 주소를 덮어쓰지 않는다",
	render: () => {
		const [state] = useState(createGatedTemplateCreateClient);
		(window as unknown as { __appRegLateRelease?: () => void }).__appRegLateRelease = state.release;
		return (
			<PluginAppHost
				initialEntries={["/tools/templates/new"]}
				plugins={[]}
				client={state.client}
				onHistory={(history) => {
					(window as unknown as { __appRegLateHistory?: RouterHistory }).__appRegLateHistory = history;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(title, "늦게 끝날 틀");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		await waitFor(() => expect(canvas.getByRole("button", { name: "저장" })).toBeDisabled());
		await userEvent.click(canvas.getByRole("button", { name: "목록으로" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "나가기" }));
		await canvas.findByText("공지 틀");
		await userEvent.click(canvas.getByText("공지 틀").closest("tr") as HTMLElement);
		const secondTitle = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(secondTitle, " 편집 중");
		(window as unknown as { __appRegLateRelease?: () => void }).__appRegLateRelease?.();
		await new Promise((resolve) => setTimeout(resolve, 150));
		expect((window as unknown as { __appRegLateHistory?: RouterHistory }).__appRegLateHistory?.location.pathname).toBe(
			`/tools/templates/${TEMPLATE_FIRST}`,
		);
		expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("공지 틀 편집 중");
	},
};

export const AdmApp24: Story = {
	name: "ADM-APP-24 설정 기본 주소나 알 수 없는 1단 설정 주소로 들어가면 사이트 탭으로 이동하고 사이드바에는 화면 모드 전환이 없다",
	render: () => (
		<PluginAppHost
			initialEntries={["/settings"]}
			plugins={[]}
			onHistory={(history) => {
				(window as unknown as { __app24History?: RouterHistory }).__app24History = history;
			}}
		/>
	),
	play: async ({ canvas }) => {
		const getHistory = () => (window as unknown as { __app24History?: RouterHistory }).__app24History;
		// ADM-APP-24.1
		await waitFor(() => expect(getHistory()?.location.pathname).toBe("/settings/site"));
		getHistory()?.push("/settings/unknown");
		await waitFor(() => {
			// ADM-APP-24.2
			expect([
				getHistory()?.location.pathname,
				canvas.getByRole("tab", { name: "사이트" }).getAttribute("aria-selected"),
			]).toEqual(["/settings/site", "true"]);
		});
		// ADM-APP-24.3
		expect(sidebar().queryByRole("radiogroup", { name: "화면 모드" })).toBeNull();
	},
};

export const AdmApp25: Story = {
	name: "ADM-APP-25 설정 화면의 플러그인 설정 탭을 누르면 해당 주소로 이동하고 사이드바 설정 메뉴가 활성 상태로 유지된다",
	render: () => {
		const [plugin] = useState(() =>
			defineAdminPlugin({
				name: "search",
				settingsTabs: [{ id: "index", label: "검색", Component: () => <p className="m-0">검색 설정 본문</p> }],
			}),
		);
		return (
			<PluginAppHost
				initialEntries={["/settings/site"]}
				plugins={[plugin]}
				onHistory={(history) => {
					(window as unknown as { __app25History?: RouterHistory }).__app25History = history;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const searchTab = await canvas.findByRole("tab", { name: "검색" });
		await userEvent.click(searchTab);
		// ADM-APP-25.1
		await waitFor(() =>
			expect((window as unknown as { __app25History?: RouterHistory }).__app25History?.location.pathname).toBe(
				"/settings/search/index",
			),
		);
		// ADM-APP-25.2
		expect(await canvas.findByText("검색 설정 본문")).toBeVisible();
		// ADM-APP-25.3
		expect(sidebar().getByRole("button", { name: "설정" })).toHaveAttribute("aria-current", "page");
	},
};

export const AdmApp26: Story = {
	name: "ADM-APP-26 오류가 난 플러그인 설정 탭에서 콜론 키가 겹치는 다른 플러그인 설정 탭으로 옮기면 새 탭이 정상 표시된다",
	parameters: ignoreCaughtError("EXPECTED_ALWAYS_BROKEN"),
	render: () => {
		const [plugins] = useState(() => [
			defineAdminPlugin({
				name: "a:b",
				settingsTabs: [{ id: "c", label: "깨진 탭", Component: AlwaysBrokenPage }],
			}),
			defineAdminPlugin({
				name: "a",
				settingsTabs: [
					{ id: "b:c", label: "정상 콜론 탭", Component: () => <p className="m-0">콜론 충돌 없는 본문</p> },
				],
			}),
		]);
		return <PluginAppHost initialEntries={["/settings/a%3Ab/c"]} plugins={plugins} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("화면을 열지 못했어요");
		await userEvent.click(canvas.getByRole("tab", { name: "정상 콜론 탭" }));
		// ADM-APP-26.1
		await waitFor(() => expect(canvas.queryByText("화면을 열지 못했어요")).toBeNull());
		// ADM-APP-26.2
		expect(await canvas.findByText("콜론 충돌 없는 본문")).toBeVisible();
	},
};

export const AdmApp27: Story = {
	name: "ADM-APP-27 없는 플러그인 설정 탭으로 이동하면 설정 탭 줄을 유지한 채 안내 문구를 보여 주고 편집기 상태 줄 도구를 숨긴다",
	render: () => (
		<PluginAppHost
			initialEntries={[`/c/posts/${FIRST_POST_ID}`]}
			plugins={[mdxPlugin]}
			onHistory={(history) => {
				(window as unknown as { __app27History?: RouterHistory }).__app27History = history;
			}}
		/>
	),
	play: async ({ canvas }) => {
		await statusBar().findByRole("button", { name: "MDX" });
		(window as unknown as { __app27History?: RouterHistory }).__app27History?.push("/settings/missing/tab");
		// ADM-APP-27.1
		await waitFor(() =>
			expect(canvas.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual([
				"사이트",
				"언어",
				"컬렉션",
				"관리자",
			]),
		);
		// ADM-APP-27.2
		expect(await canvas.findByText("페이지를 찾을 수 없어요")).toBeVisible();
		// ADM-APP-27.3
		await waitFor(() => expect(statusBar().queryByRole("button", { name: "MDX" })).toBeNull());
	},
};

export const AdmApp30: Story = {
	name: "ADM-APP-30 3단 이상 설정 주소나 잘못 인코딩된 설정 주소로 들어가면 크래시 없이 페이지를 찾을 수 없어요 안내를 표시한다",
	render: () => {
		const [plugin] = useState(() =>
			defineAdminPlugin({
				name: "search",
				settingsTabs: [{ id: "index", label: "검색", Component: () => <p className="m-0">검색 설정</p> }],
			}),
		);
		return (
			<PluginAppHost
				initialEntries={["/settings/search/index/extra"]}
				plugins={[plugin]}
				onHistory={(history) => {
					(window as unknown as { __app30History?: RouterHistory }).__app30History = history;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		// ADM-APP-30.1
		expect(await canvas.findByText("페이지를 찾을 수 없어요")).toBeVisible();
		const history = (window as unknown as { __app30History?: RouterHistory }).__app30History;
		history?.push("/settings/search/index");
		await canvas.findByText("검색 설정");
		history?.push("/settings/%E0%A4%A/tab");
		await waitFor(() => {
			// ADM-APP-30.2
			expect([canvas.queryByText("검색 설정"), canvas.getByText("페이지를 찾을 수 없어요").textContent]).toEqual([
				null,
				"페이지를 찾을 수 없어요",
			]);
		});
	},
};

export const AdmApp31: Story = {
	name: "ADM-APP-31 설정 사이트 탭에서 사이트 이름을 저장하면 사이드바의 사이트 이름도 함께 바뀐다",
	render: () => <PluginAppHost initialEntries={["/settings/site"]} plugins={[]} />,
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
		await userEvent.clear(input);
		await userEvent.type(input, "Monti 저널");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		// ADM-APP-31.1
		await waitFor(() => expect(sidebar().getByText("Monti 저널")).toBeVisible());
	},
};

let app28ReleaseConfig: (() => void) | null = null;
let app28ProtectedAfterSignOut: string[] = [];
let app28TrackProtected = false;
export const AdmApp28: Story = {
	name: "ADM-APP-28 설정 화면의 관리자 탭에서 로그아웃을 누르면 진행 중인 보호 조회가 늦게 돌아와도 로그인 화면으로 이동하고 보호 캐시가 비워진다",
	render: () => {
		const [client] = useState(() => {
			app28ProtectedAfterSignOut = [];
			app28TrackProtected = false;
			let holdNextConfig = false;
			const gate = createPendingGate();
			app28ReleaseConfig = gate.release;
			const base = createMemoryClient();
			const origConfigGet = base.config.get;
			base.config.get = async (input) => {
				if (app28TrackProtected) app28ProtectedAfterSignOut.push("config.get");
				if (holdNextConfig) {
					holdNextConfig = false;
					await gate.wait();
				}
				return origConfigGet(input);
			};
			const origSchemaGet = base.schema.get;
			base.schema.get = async (input) => {
				if (app28TrackProtected) app28ProtectedAfterSignOut.push("schema.get");
				return origSchemaGet(input);
			};
			const origSessionDelete = base.session.delete;
			base.session.delete = async () => {
				await origSessionDelete();
				app28TrackProtected = true;
			};
			(window as unknown as { __app28ArmHold?: () => void }).__app28ArmHold = () => {
				holdNextConfig = true;
			};
			return base;
		});
		return (
			<PluginAppHost
				initialEntries={["/settings/admin"]}
				plugins={[]}
				client={client}
				onHistory={(history) => {
					(window as unknown as { __app28History?: RouterHistory }).__app28History = history;
				}}
				onQueryClient={(queryClient) => {
					(window as unknown as { __app28QueryClient?: QueryClient }).__app28QueryClient = queryClient;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const queryClient = (window as unknown as { __app28QueryClient?: QueryClient }).__app28QueryClient;
		await canvas.findByText("admin@example.dev");
		await sidebar().findByText("Monti 블로그");
		(window as unknown as { __app28ArmHold?: () => void }).__app28ArmHold?.();
		const pendingRefetch = queryClient?.refetchQueries({ queryKey: configQueries.all });
		await userEvent.click(canvas.getByRole("button", { name: "로그아웃" }));
		// ADM-APP-28.1
		await waitFor(() =>
			expect((window as unknown as { __app28History?: RouterHistory }).__app28History?.location.pathname).toBe(
				"/sign-in",
			),
		);
		app28ReleaseConfig?.();
		await pendingRefetch?.catch(() => undefined);
		await new Promise((resolve) => setTimeout(resolve, 50));
		// ADM-APP-28.2
		expect(queryClient?.getQueryData(sessionQueries.currentKey)).toEqual({ admin: null });
		const remainingProtected =
			queryClient
				?.getQueryCache()
				.getAll()
				.filter((query) => query.queryKey[0] !== "session") ?? [];
		// ADM-APP-28.3
		expect(remainingProtected).toEqual([]);
		// ADM-APP-28.4
		expect(app28ProtectedAfterSignOut).toEqual([]);
	},
};

export const AdmApp29: Story = {
	name: "ADM-APP-29 사이트 탭에서 저장하지 않은 사이트 이름 변경이 있을 때 사이드바로 다른 화면에 가려 하면 확인 창이 뜬다",
	render: () => (
		<PluginAppHost
			initialEntries={["/settings/site"]}
			plugins={[]}
			onHistory={(history) => {
				(window as unknown as { __app29History?: RouterHistory }).__app29History = history;
			}}
		/>
	),
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
		await userEvent.clear(input);
		await userEvent.type(input, "저장 안 한 사이트");
		await userEvent.click(sidebar().getByRole("button", { name: /^미디어/ }));
		const dialog = await screen.findByRole("alertdialog");
		// ADM-APP-29.1
		await waitFor(() => expect(dialog).toBeVisible());
		// ADM-APP-29.2
		expect((window as unknown as { __app29History?: RouterHistory }).__app29History?.location.pathname).toBe(
			"/settings/site",
		);
	},
};

let regLangLockCalls = 0;
let regLangLockRelease: (() => void) | null = null;
export const RegressionLanguageLockSurvivesTabSwitch: Story = {
	name: "회귀: 언어 저장 중 다른 설정 탭을 다녀와도 쓰기 잠금이 유지되어 중복 요청으로 변경이 유실되지 않는다",
	render: () => {
		const [client] = useState(() => {
			regLangLockCalls = 0;
			const gate = createPendingGate();
			regLangLockRelease = gate.release;
			const base = createMemoryClient({ dev: true });
			base.updateSnapshot((prev) => ({ ...prev, schema: { ...prev.schema, locales: ["ko", "en"] } }));
			const origUpdate = base.schema.update;
			base.schema.update = async (input) => {
				regLangLockCalls += 1;
				await gate.wait();
				return origUpdate(input);
			};
			return base;
		});
		return <PluginAppHost initialEntries={["/settings/languages"]} plugins={[]} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await pickLanguage(canvas, "일본", "일본어 ja");
		await saveAll(canvas);
		await userEvent.click(canvas.getByRole("tab", { name: "사이트" }));
		await canvas.findByRole("textbox", { name: "사이트 이름" });
		await userEvent.click(canvas.getByRole("tab", { name: "언어" }));
		const save = headerActions(canvas).getByRole("button", { name: "저장" });
		expect([
			save.matches(":disabled"),
			(await canvas.findByRole("button", { name: "언어 추가" })).matches(":disabled"),
		]).toEqual([true, true]);
		regLangLockRelease?.();
		await canvas.findByText("설정을 저장했어요");
		expect(canvasElement.querySelector('[data-locale="ja"]')).not.toBeNull();
		expect(regLangLockCalls).toBe(1);
	},
};

let regLateWriteRelease: (() => void) | null = null;
let regLateWriteSchemaGetAfterSignOut = 0;
let regLateWriteTrack = false;
export const RegressionLateLanguageWriteAfterSignOutDoesNotResurrectCache: Story = {
	name: "회귀: 로그아웃 뒤 늦게 도착한 언어 저장 응답이 비워진 스키마 캐시를 되살리지 않는다",
	render: () => {
		const [client] = useState(() => {
			regLateWriteSchemaGetAfterSignOut = 0;
			regLateWriteTrack = false;
			const gate = createPendingGate();
			regLateWriteRelease = gate.release;
			const base = createMemoryClient({ dev: true });
			base.updateSnapshot((prev) => ({ ...prev, schema: { ...prev.schema, locales: ["ko", "en"] } }));
			const origUpdate = base.schema.update;
			base.schema.update = async (input) => {
				await gate.wait();
				return origUpdate(input);
			};
			const origGet = base.schema.get;
			base.schema.get = async (input) => {
				if (regLateWriteTrack) regLateWriteSchemaGetAfterSignOut += 1;
				return origGet(input);
			};
			return base;
		});
		return (
			<PluginAppHost
				initialEntries={["/settings/languages"]}
				plugins={[]}
				client={client}
				onHistory={(history) => {
					(window as unknown as { __regLateHistory?: RouterHistory }).__regLateHistory = history;
				}}
				onQueryClient={(queryClient) => {
					(window as unknown as { __regLateQueryClient?: QueryClient }).__regLateQueryClient = queryClient;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const queryClient = (window as unknown as { __regLateQueryClient?: QueryClient }).__regLateQueryClient;
		await pickLanguage(canvas, "일본", "일본어 ja");
		await saveAll(canvas);
		await userEvent.click(canvas.getByRole("tab", { name: "관리자" }));
		await userEvent.click(await canvas.findByRole("button", { name: "로그아웃" }));
		await waitFor(() =>
			expect((window as unknown as { __regLateHistory?: RouterHistory }).__regLateHistory?.location.pathname).toBe(
				"/sign-in",
			),
		);
		regLateWriteTrack = true;
		regLateWriteRelease?.();
		await new Promise((resolve) => setTimeout(resolve, 60));
		const nonSessionQueries =
			queryClient
				?.getQueryCache()
				.getAll()
				.filter((query) => query.queryKey[0] !== "session") ?? [];
		expect(nonSessionQueries).toEqual([]);
		expect(regLateWriteSchemaGetAfterSignOut).toBe(0);
	},
};

let regPreserveServerCollection: ReturnType<typeof createMemoryClient> | null = null;
export const RegressionLanguageUpdatePreservesServerAddedCollection: Story = {
	name: "회귀: 언어 탭을 연 뒤 서버에 추가된 컬렉션이 있어도 언어 변경 시 최신 스키마와 합쳐 컬렉션을 보존한다",
	render: () => {
		const [client] = useState(() => {
			const base = createMemoryClient({ dev: true });
			base.updateSnapshot((prev) => ({ ...prev, schema: { ...prev.schema, locales: ["ko", "en"] } }));
			regPreserveServerCollection = base;
			return base;
		});
		return <PluginAppHost initialEntries={["/settings/languages"]} plugins={[]} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("button", { name: "한국어 더 보기" });
		regPreserveServerCollection?.updateSnapshot((prev) => ({
			...prev,
			schema: {
				...prev.schema,
				collections: {
					...prev.schema.collections,
					products: { label: "상품", body: false, fields: { name: { type: "text", label: "상품명" } } },
				},
			},
		}));
		await pickLanguage(canvas, "일본", "일본어 ja");
		await saveAll(canvas);
		await canvas.findByText("설정을 저장했어요");
		expect(canvasElement.querySelector('[data-locale="ja"]')).not.toBeNull();
		expect(Object.keys(regPreserveServerCollection?.getSnapshot().schema.collections ?? {})).toContain("products");
	},
};

function createDeferredForbiddenLocaleClient(onRelease: (release: () => void) => void) {
	const gate = createPendingGate();
	onRelease(gate.release);
	const base = createMemoryClient({ dev: true });
	base.updateSnapshot((prev) => ({ ...prev, schema: { ...prev.schema, locales: ["ko", "en"] } }));
	base.schema.update = async () => {
		await gate.wait();
		throw new AdminClientError("FORBIDDEN", "권한 없음");
	};
	return base;
}

let regTabFailRelease: (() => void) | null = null;
export const RegressionLanguageFailureToastAfterTabSwitch: Story = {
	name: "회귀: 언어 저장 중 다른 설정 탭을 다녀온 뒤 서버가 거절하면 오류 안내를 표시한다",
	render: () => {
		const [client] = useState(() =>
			createDeferredForbiddenLocaleClient((release) => {
				regTabFailRelease = release;
			}),
		);
		return <PluginAppHost initialEntries={["/settings/languages"]} plugins={[]} client={client} />;
	},
	play: async ({ canvas }) => {
		await pickLanguage(canvas, "일본", "일본어 ja");
		await saveAll(canvas);
		await userEvent.click(canvas.getByRole("tab", { name: "사이트" }));
		await canvas.findByRole("textbox", { name: "사이트 이름" });
		await userEvent.click(canvas.getByRole("tab", { name: "언어" }));
		await canvas.findByRole("button", { name: "언어 추가" });
		regTabFailRelease?.();
		expect(await canvas.findByText("이 일을 할 권한이 없어요.")).toBeVisible();
	},
};

let regPluginTabFailRelease: (() => void) | null = null;
export const RegressionLanguageFailureToastAfterPluginTabSwitch: Story = {
	name: "회귀: 언어 저장 중 플러그인 설정 탭으로 옮긴 뒤 서버가 거절해도 오류 토스트가 뜨고 돌아오면 초안이 남아 있다",
	render: () => {
		const [plugin] = useState(() =>
			defineAdminPlugin({
				name: "search",
				settingsTabs: [{ id: "index", label: "검색", Component: () => <p className="m-0">검색 설정</p> }],
			}),
		);
		const [client] = useState(() =>
			createDeferredForbiddenLocaleClient((release) => {
				regPluginTabFailRelease = release;
			}),
		);
		return <PluginAppHost initialEntries={["/settings/languages"]} plugins={[plugin]} client={client} />;
	},
	play: async ({ canvas }) => {
		await pickLanguage(canvas, "일본", "일본어 ja");
		await saveAll(canvas);
		await userEvent.click(canvas.getByRole("tab", { name: "검색" }));
		await canvas.findByText("검색 설정");
		regPluginTabFailRelease?.();
		expect(await canvas.findByText("이 일을 할 권한이 없어요.")).toBeVisible();
		await userEvent.click(canvas.getByRole("tab", { name: "언어" }));
		await waitFor(() => expect(headerActions(canvas).getByRole("button", { name: "저장" })).toBeEnabled());
	},
};

let regLeaveSiteFailRelease: (() => void) | null = null;
export const RegressionSiteSaveLeaveToSidebarShowsToast: Story = {
	name: "회귀: 사이트 이름 저장 중 사이드바로 다른 화면에 나가도 이탈 확인 없이 이동하고 실패 시 토스트를 표시한다",
	render: () => {
		const [client] = useState(() => {
			const gate = createPendingGate();
			regLeaveSiteFailRelease = gate.release;
			const base = createMemoryClient({ dev: true });
			base.config.update = async () => {
				await gate.wait();
				throw new AdminClientError("FORBIDDEN", "권한 없음");
			};
			return base;
		});
		return (
			<PluginAppHost
				initialEntries={["/settings/site"]}
				plugins={[]}
				client={client}
				onHistory={(history) => {
					(window as unknown as { __regLeaveSiteHistory?: RouterHistory }).__regLeaveSiteHistory = history;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
		await userEvent.clear(input);
		await userEvent.type(input, "바뀐 사이트");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		await userEvent.click(sidebar().getByRole("button", { name: /^미디어/ }));
		await waitFor(() =>
			expect(
				(window as unknown as { __regLeaveSiteHistory?: RouterHistory }).__regLeaveSiteHistory?.location.pathname,
			).toBe("/media"),
		);
		expect(screen.queryByRole("alertdialog")).toBeNull();
		regLeaveSiteFailRelease?.();
		expect(await canvas.findByText("이 일을 할 권한이 없어요.")).toBeVisible();
	},
};

let regNotFoundSaveRelease: (() => void) | null = null;
export const RegressionSiteSaveBackToNotFoundShowsToast: Story = {
	name: "회귀: 사이트 이름 저장 중 오류 안내 화면으로 돌아가도 성공 토스트와 변경된 이름이 표시된다",
	render: () => {
		const [client] = useState(() => {
			const gate = createPendingGate();
			regNotFoundSaveRelease = gate.release;
			const base = createMemoryClient({ dev: true });
			const origUpdate = base.config.update;
			base.config.update = async (input) => {
				await gate.wait();
				return origUpdate(input);
			};
			return base;
		});
		return (
			<PluginAppHost
				initialEntries={["/settings/search/index/extra"]}
				plugins={[]}
				client={client}
				onHistory={(history) => {
					(window as unknown as { __regNotFoundHistory?: RouterHistory }).__regNotFoundHistory = history;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await canvas.findByText("페이지를 찾을 수 없어요");
		await userEvent.click(sidebar().getByRole("button", { name: /^설정/ }));
		const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
		await userEvent.clear(input);
		await userEvent.type(input, "Monti 프레스");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		(window as unknown as { __regNotFoundHistory?: RouterHistory }).__regNotFoundHistory?.back();
		await canvas.findByText("페이지를 찾을 수 없어요");
		regNotFoundSaveRelease?.();
		expect(await canvas.findByText("설정을 저장했어요")).toBeVisible();
		await waitFor(() => expect(sidebar().getByText("Monti 프레스")).toBeVisible());
	},
};

/** `useUnsavedGuard`를 쓰는 페이지. 단추로 변경을 켜고, `confirmDiscard()`가 돌려준 답을 차례대로 적는다. */
function GuardedBoardPage({ startsDirty, api, search }: { startsDirty: boolean } & AdminPluginPageProps) {
	const [dirty, setDirty] = useState(startsDirty);
	const [answers, setAnswers] = useState<boolean[]>([]);
	const { confirmDiscard } = useUnsavedGuard(dirty);
	const ask = () => void confirmDiscard().then((answer) => setAnswers((was) => [...was, answer]));
	const saveAndMove = () => {
		setDirty(false);
		api.navigate("/media");
	};
	const discardAndMove = async () => {
		if (await confirmDiscard()) api.navigate("/media");
	};
	return (
		<PageShell flushBottom header={<PageHeader title="보드" />}>
			<div className="flex flex-wrap gap-2 pt-4">
				<Button onClick={() => setDirty(true)}>고치기</Button>
				<Button onClick={ask}>버리기 묻기</Button>
				<Button
					onClick={() => {
						ask();
						ask();
					}}
				>
					두 번 묻기
				</Button>
				<Button onClick={() => api.navigate("/p/demo/board?item=b")}>다른 항목</Button>
				<Button onClick={saveAndMove}>저장 후 이동</Button>
				<Button onClick={() => setTimeout(() => setDirty(false), 500)}>늦게 저장</Button>
				<Button onClick={() => void discardAndMove()}>확인 후 이동</Button>
			</div>
			<output className="pt-4">답: {answers.join(", ")}</output>
			{search ? <p className="pt-2">{search}</p> : null}
		</PageShell>
	);
}

const boardPlugin = (Component: (props: AdminPluginPageProps) => ReactNode) =>
	defineAdminPlugin({ name: "demo", pages: [{ id: "board", label: "보드", Component }] });
const dirtyBoardPlugin = boardPlugin((props) => <GuardedBoardPage {...props} startsDirty />);
const cleanBoardPlugin = boardPlugin((props) => <GuardedBoardPage {...props} startsDirty={false} />);

const leaveDialog = () => screen.findByRole("alertdialog", { name: "저장하지 않고 나갈까요?" });
const answerLeave = async (name: "취소" | "나가기") => {
	await userEvent.click(within(await leaveDialog()).getByRole("button", { name }));
	await waitFor(() => {
		if (screen.queryByRole("alertdialog")) throw new Error("확인 창이 아직 닫히지 않았다");
	});
};
const answersShown = () => document.querySelector("output")?.textContent;

let app70History: RouterHistory | null = null;
export const GuardsUnsavedPluginPage: Story = {
	name: "ADM-APP-70 useUnsavedGuard가 켜진 플러그인 페이지에서 다른 화면으로 이동하려 하면 호스트 이탈 확인 창으로 보호한다",
	render: () => (
		<PluginAppHost
			initialEntries={["/p/demo/board"]}
			plugins={[dirtyBoardPlugin]}
			onHistory={(history) => {
				app70History = history;
			}}
		/>
	),
	play: async () => {
		await screen.findByRole("button", { name: "버리기 묻기" });
		await userEvent.click(sidebar().getByRole("button", { name: /^미디어/ }));
		await answerLeave("취소");
		// ADM-APP-70.1
		expect([app70History?.location.pathname, answersShown()]).toEqual(["/p/demo/board", "답: "]);
		await userEvent.click(sidebar().getByRole("button", { name: /^미디어/ }));
		await answerLeave("나가기");
		// ADM-APP-70.2
		await waitFor(() => expect(app70History?.location.pathname).toBe("/media"));
	},
};

const searchBoardPlugin = boardPlugin(({ api, search }) => (
	<PageShell flushBottom header={<PageHeader title="보드" />}>
		<div className="flex flex-col items-start gap-4 pt-4">
			<Button onClick={() => api.navigate("/p/demo/board?item=xyz")}>다른 항목</Button>
			<output>{search}</output>
		</div>
	</PageShell>
));

export const PassesSearchToPluginPage: Story = {
	name: "ADM-APP-71 쿼리 문자열이 붙은 플러그인 페이지로 이동하면 현재 쿼리가 페이지 컴포넌트에 전달된다",
	render: () => <PluginAppHost initialEntries={["/p/demo/board?item=abc&tab=open"]} plugins={[searchBoardPlugin]} />,
	play: async () => {
		const move = await screen.findByRole("button", { name: "다른 항목" });
		// ADM-APP-71.1
		expect(answersShown()).toBe("?item=abc&tab=open");
		await userEvent.click(move);
		// ADM-APP-71.2
		await waitFor(() => expect(answersShown()).toBe("?item=xyz"));
	},
};

export const ConfirmsDiscardInPluginPage: Story = {
	name: "ADM-APP-72 useUnsavedGuard의 confirmDiscard는 변경이 없으면 바로 통과하고 변경이 있으면 공통 확인 창을 공유해 결과를 돌려준다",
	render: () => <PluginAppHost initialEntries={["/p/demo/board"]} plugins={[cleanBoardPlugin]} />,
	play: async () => {
		await userEvent.click(await screen.findByRole("button", { name: "버리기 묻기" }));
		await waitFor(() => {
			// ADM-APP-72.1
			expect([answersShown(), screen.queryByRole("alertdialog")]).toEqual(["답: true", null]);
		});
		await userEvent.click(screen.getByRole("button", { name: "고치기" }));
		await userEvent.click(screen.getByRole("button", { name: "버리기 묻기" }));
		await answerLeave("취소");
		// ADM-APP-72.2
		await waitFor(() => expect(answersShown()).toBe("답: true, false"));
		await userEvent.click(screen.getByRole("button", { name: "두 번 묻기" }));
		await leaveDialog();
		const dialogs = screen.getAllByRole("alertdialog").length;
		await answerLeave("나가기");
		await waitFor(() => {
			// ADM-APP-72.3
			expect([dialogs, answersShown()]).toEqual([1, "답: true, false, true, true"]);
		});
	},
};

export const RegressionQueryMoveKeepsPluginEdits: Story = {
	name: "회귀: 저장하지 않은 플러그인 페이지에서 쿼리만 바꾸는 이동은 묻지 않고 페이지를 그대로 둔다",
	render: () => <PluginAppHost initialEntries={["/p/demo/board?item=a"]} plugins={[dirtyBoardPlugin]} />,
	play: async () => {
		await userEvent.click(await screen.findByRole("button", { name: "버리기 묻기" }));
		await answerLeave("취소");
		await userEvent.click(screen.getByRole("button", { name: "다른 항목" }));
		await waitFor(() => expect(screen.getByText("?item=b")).toBeVisible());
		expect([screen.queryByRole("alertdialog"), answersShown()]).toEqual([null, "답: false"]);
	},
};

export const RegressionSaveOrDiscardMoveNoDoublePrompt: Story = {
	name: "회귀: 저장 직후 이동과 confirmDiscard 승인 직후 이동은 이탈 확인 창을 다시 띄우지 않는다",
	render: () => (
		<PluginAppHost
			initialEntries={["/p/demo/board"]}
			plugins={[dirtyBoardPlugin]}
			onHistory={(history) => {
				app70History = history;
			}}
		/>
	),
	play: async () => {
		await userEvent.click(await screen.findByRole("button", { name: "저장 후 이동" }));
		await waitFor(() => expect(app70History?.location.pathname).toBe("/media"));
		expect(screen.queryByRole("alertdialog")).toBeNull();
		app70History?.push("/p/demo/board");
		await userEvent.click(await screen.findByRole("button", { name: "확인 후 이동" }));
		await answerLeave("나가기");
		await waitFor(() => expect(app70History?.location.pathname).toBe("/media"));
		expect(screen.queryByRole("alertdialog")).toBeNull();
	},
};

export const RegressionLateSaveAnswersLeaveDialog: Story = {
	name: "회귀: 이탈 확인 창이 열린 사이 저장이 끝나 남은 변경이 없으면 창이 저절로 닫히고 하려던 이동을 한다",
	render: () => (
		<PluginAppHost
			initialEntries={["/p/demo/board"]}
			plugins={[cleanBoardPlugin]}
			onHistory={(history) => {
				app70History = history;
			}}
		/>
	),
	play: async () => {
		await userEvent.click(await screen.findByRole("button", { name: "고치기" }));
		await userEvent.click(screen.getByRole("button", { name: "늦게 저장" }));
		await userEvent.click(screen.getByRole("button", { name: "버리기 묻기" }));
		await leaveDialog();
		await waitFor(() => expect([screen.queryByRole("alertdialog"), answersShown()]).toEqual([null, "답: true"]));
		await userEvent.click(screen.getByRole("button", { name: "고치기" }));
		await userEvent.click(screen.getByRole("button", { name: "늦게 저장" }));
		await userEvent.click(sidebar().getByRole("button", { name: /^미디어/ }));
		await leaveDialog();
		await waitFor(() => expect(app70History?.location.pathname).toBe("/media"));
		expect(screen.queryByRole("alertdialog")).toBeNull();
	},
};

const standaloneTabPlugin = defineAdminPlugin({
	name: "demo",
	toolsTabs: [{ id: "board", label: "보드", Component: (props) => <GuardedBoardPage {...props} startsDirty /> }],
});

export const RegressionDiscardWithoutPageHost: Story = {
	name: "회귀: 확인 창을 그려 줄 페이지가 없는 도구 탭에서도 confirmDiscard가 창을 열고, 탭을 떠나면 창도 닫힌다",
	render: () => (
		<PluginAppHost
			initialEntries={["/tools/demo/board"]}
			plugins={[standaloneTabPlugin]}
			onHistory={(history) => {
				app70History = history;
			}}
		/>
	),
	play: async () => {
		await userEvent.click(await screen.findByRole("button", { name: "두 번 묻기" }));
		await answerLeave("나가기");
		await waitFor(() => expect(answersShown()).toBe("답: true, true"));
		await userEvent.click(screen.getByRole("button", { name: "버리기 묻기" }));
		await leaveDialog();
		app70History?.push("/media");
		await waitFor(() => expect([screen.queryByRole("alertdialog"), answersShown()]).toEqual([null, undefined]));
	},
};

function UploadPage({ api }: AdminPluginPageProps) {
	const [result, setResult] = useState("");
	const upload = async () => {
		const percents: number[] = [];
		const file = new File(["memo"], "memo.txt", { type: "text/plain" });
		const item = await api.uploadMedia(file, { onProgress: (percent) => percents.push(percent) });
		setResult(`${item.filename} ${percents.at(-1)}%`);
	};
	return (
		<PageShell flushBottom header={<PageHeader title="보드" />}>
			<div className="flex flex-col items-start gap-4 pt-4">
				<Button onClick={() => void upload()}>올리기</Button>
				<output>{result}</output>
			</div>
		</PageShell>
	);
}

const uploadClient = createMemoryClient();
export const RegressionPluginUploadsThroughHost: Story = {
	name: "회귀: 플러그인 페이지의 uploadMedia가 앱의 클라이언트와 전송기로 파일을 등록하고 사이드바의 미디어 수를 늘린다",
	render: () => (
		<PluginAppHost
			initialEntries={["/p/demo/board"]}
			plugins={[boardPlugin(UploadPage)]}
			client={uploadClient}
			transport={memoryTransport}
		/>
	),
	play: async () => {
		const mediaItem = () => sidebar().getByRole("button", { name: /^미디어/ }).textContent;
		const before = uploadClient.getSnapshot().media.length;
		const upload = await screen.findByRole("button", { name: "올리기" });
		await waitFor(() => expect(mediaItem()).toBe(`미디어${before}`));
		await userEvent.click(upload);
		await waitFor(() => expect([answersShown(), mediaItem()]).toEqual(["memo.txt 100%", `미디어${before + 1}`]));
		expect(uploadClient.getSnapshot().media[0]).toMatchObject({ filename: "memo.txt", folder_id: null });
	},
};
