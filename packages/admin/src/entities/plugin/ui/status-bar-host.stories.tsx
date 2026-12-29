import { AiChatPanel, Button, FloatingPanel, PageHeader, PageShell } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { History, Inbox, Languages, Rocket } from "lucide-react";
import { useState } from "react";
import { configure, expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import { deployPlugin, mdxPlugin, seoPlugin } from "../../../fixtures/plugins.tsx";
import { createMemoryClient, type MemoryClient, memoryTransport } from "../../../shared/api/memory-client.ts";
import { AdminClientProvider, createAdminQueryClient } from "../../../shared/api/provider.tsx";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import { SETTINGS_PREFIX } from "../../../shared/settings/keys.ts";
import type { AdminPluginContext } from "../model/types.ts";
import { type AdminPlugin, type AdminPluginPopupProps, defineAdminPlugin } from "../plugin.ts";
import { PluginsProvider } from "./plugins-provider.tsx";
import { StatusBarScope, useStatusBarContext } from "./status-bar-scope.tsx";

// 앱 공통 상태 줄의 플러그인 단추와 우하단 팝업. 화면 하나를 띄우고, 화면 안 단추로 맥락을 바꿔 본다.

// `findBy*`와 `waitFor`가 기다리는 최대 시간. 기본값 1초는 느린 CI에서 팝오버가 다 닫히기 전에 끝난다(편집 화면은 `story-harness.tsx`).
configure({ asyncUtilTimeout: 5000 });

const CONTEXTS = {
	posts: { screen: "list", collection: "posts" },
	tags: { screen: "list", collection: "tags" },
	editor: { screen: "editor", collection: "posts", entryId: "e1" },
} satisfies Record<string, AdminPluginContext>;

/** 예상한 경계 오류만 조용히 걸러내고 그 밖의 오류는 `console.error`로 남겨 실패시킨다. */
function ignoreCaughtError(expectedMessage: string) {
	return {
		react: {
			rootOptions: {
				onCaughtError(error: unknown) {
					if (error instanceof Error && error.message === expectedMessage) return;
					console.error(error);
				},
			},
		},
	};
}

/** 맥락과 오른쪽 보조 패널을 단추로 바꾸는 화면 하나. */
function DemoScreen({ initial }: { initial: keyof typeof CONTEXTS }) {
	const [context, setContext] = useState<AdminPluginContext>(CONTEXTS[initial]);
	const [sideOpen, setSideOpen] = useState(false);
	useStatusBarContext(context);
	return (
		<PageShell
			flushBottom
			header={<PageHeader title="화면" />}
			sidePanel={
				sideOpen ? (
					<FloatingPanel title="상세 패널" onClose={() => setSideOpen(false)}>
						<p className="m-0">오른쪽 보조 패널</p>
					</FloatingPanel>
				) : undefined
			}
		>
			<div className="flex gap-2 pt-4">
				<Button onClick={() => setContext(CONTEXTS.tags)}>태그 목록으로</Button>
				<Button onClick={() => setContext(CONTEXTS.posts)}>글 목록으로</Button>
				<Button onClick={() => setSideOpen((prev) => !prev)}>보조 패널 토글</Button>
			</div>
		</PageShell>
	);
}

function HostDemo({
	plugins,
	initial = "posts",
	client: providedClient,
	language = "ko",
}: {
	plugins: readonly AdminPlugin[];
	initial?: keyof typeof CONTEXTS;
	client?: MemoryClient;
	language?: "ko" | "en";
}) {
	const [client] = useState(() => providedClient ?? createMemoryClient());
	const [queryClient] = useState(() => createAdminQueryClient());
	return (
		<QueryClientProvider client={queryClient}>
			<AdminClientProvider client={client} transport={memoryTransport}>
				<I18nProvider language={language}>
					<PluginsProvider plugins={plugins}>
						<div className="flex h-screen flex-col">
							<StatusBarScope>
								<DemoScreen initial={initial} />
							</StatusBarScope>
						</div>
					</PluginsProvider>
				</I18nProvider>
			</AdminClientProvider>
		</QueryClientProvider>
	);
}

const meta = {
	title: "Entities/Plugin/StatusBarHost",
	component: HostDemo,
	parameters: { layout: "fullscreen" },
	args: { plugins: [deployPlugin, seoPlugin] },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta<typeof HostDemo>;
export default meta;

type Story = StoryObj<typeof meta>;

const statusBar = () => within(document.querySelector('[data-slot="status-bar"]') as HTMLElement);
const deployButton = () => statusBar().getByRole("button", { name: /^배포/ });
const deployPopup = () => screen.queryByRole("region", { name: "배포" });

async function openDeploy() {
	await userEvent.click(await statusBar().findByRole("button", { name: /^배포/ }));
	await screen.findByRole("region", { name: "배포" });
}

export const OpensPopup: Story = {
	name: "ADM-PLG-1 상태 줄에 등록한 플러그인 단추를 누르면 우하단에 해당 팝업을 연다",
	play: async () => {
		await openDeploy();
		const slot = (name: string) => document.querySelector(`[data-slot="${name}"]`) as HTMLElement;
		const bar = slot("status-bar").getBoundingClientRect();
		const buttons = within(slot("status-bar-end")).getAllByRole("button");
		const badges = buttons.map((button) => button.querySelector('[data-slot="status-bar-button-badge"]')?.textContent);
		// ADM-PLG-1.1
		expect(buttons.map((button) => button.textContent)).toEqual(["배포2", "SEO"]);
		// ADM-PLG-1.1
		expect(badges).toEqual(["2", undefined]);
		// ADM-PLG-1.1
		expect(buttons.at(-1)?.getBoundingClientRect().right).toBe(bar.right);
		// ADM-PLG-1.2
		expect(deployButton()).toHaveAttribute("aria-pressed", "true");
		const popup = within(slot("workspace-floating")).getByRole("region", { name: "배포" });
		// ADM-PLG-1.3
		expect(popup).toBeVisible();
		// ADM-PLG-1.3
		expect(popup).toHaveAttribute("data-surface", "floating");
		const gaps = () => {
			const box = popup.getBoundingClientRect();
			return { right: slot("status-bar-host").getBoundingClientRect().right - box.right, bottom: bar.top - box.bottom };
		};
		// ADM-PLG-1.3
		await waitFor(() => expect(gaps()).toEqual({ right: 20, bottom: 4 }));
	},
};

export const OnePopupAtATime: Story = {
	name: "ADM-PLG-2 다른 상태 줄 단추를 누르면 열려 있던 팝업을 닫고 새 팝업만 연다",
	play: async () => {
		await openDeploy();
		await userEvent.click(statusBar().getByRole("button", { name: "SEO" }));
		// ADM-PLG-2.1
		await waitFor(() => expect(deployPopup()).toBeNull());
		// ADM-PLG-2.2
		expect(deployButton()).toHaveAttribute("aria-pressed", "false");
		// ADM-PLG-2.3
		expect(screen.getByRole("region", { name: "SEO" })).toBeVisible();
	},
};

export const KeepsInputAcrossContext: Story = {
	name: "ADM-PLG-3 화면 맥락이 바뀌어도 열려 있는 플러그인 팝업의 입력 상태는 유지되고 새 맥락이 전달된다",
	args: { plugins: [deployPlugin] },
	play: async () => {
		await openDeploy();
		const popup = within(deployPopup() as HTMLElement);
		await userEvent.type(popup.getByRole("textbox", { name: "메모" }), "1차 배포");
		await userEvent.click(screen.getByRole("button", { name: "태그 목록으로" }));
		// ADM-PLG-3.1
		expect(within(deployPopup() as HTMLElement).getByRole("textbox", { name: "메모" })).toHaveValue("1차 배포");
		// ADM-PLG-3.2
		await waitFor(() => expect(within(deployPopup() as HTMLElement).getByText("컬렉션: tags")).toBeVisible());
	},
};

export const ClosesWithCloseButton: Story = {
	name: "ADM-PLG-4 열린 플러그인 팝업의 닫기 단추를 누르면 팝업이 닫힌다",
	args: { plugins: [deployPlugin] },
	play: async () => {
		await openDeploy();
		await userEvent.click(within(deployPopup() as HTMLElement).getByRole("button", { name: "닫기" }));
		// ADM-PLG-4.1
		await waitFor(() => expect(deployPopup()).toBeNull());
		// ADM-PLG-4.2
		expect(deployButton()).toHaveAttribute("aria-pressed", "false");
	},
};

export const ClosesWithEscape: Story = {
	name: "ADM-PLG-5 열린 플러그인 팝업에서 Escape 키를 누르면 팝업이 닫힌다",
	args: { plugins: [deployPlugin] },
	play: async () => {
		await openDeploy();
		await userEvent.keyboard("{Escape}");
		// ADM-PLG-5.1
		await waitFor(() => expect(deployPopup()).toBeNull());
		// ADM-PLG-5.2
		expect(deployButton()).toHaveAttribute("aria-pressed", "false");
	},
};

export const HidesWhenConditionFails: Story = {
	name: "ADM-PLG-6 플러그인의 표시 조건이 거짓이 되면 단추를 숨기고 열려 있던 팝업도 닫는다",
	args: { plugins: [mdxPlugin], initial: "editor" },
	play: async () => {
		await userEvent.click(await statusBar().findByRole("button", { name: "MDX" }));
		await screen.findByRole("region", { name: "MDX" });
		await userEvent.click(screen.getByRole("button", { name: "글 목록으로" }));
		// ADM-PLG-6.1
		await waitFor(() => expect(statusBar().queryByRole("button", { name: "MDX" })).toBeNull());
		// ADM-PLG-6.2
		expect(screen.queryByRole("region", { name: "MDX" })).toBeNull();
	},
};

export const KeyboardReordersAndCoversSidePanel: Story = {
	name: "회귀: Alt+화살표 키로 단추 순서를 바꾸고 오른쪽 보조 패널이 열려도 팝업은 제자리에서 그 위에 뜬다",
	play: async () => {
		const seo = await statusBar().findByRole("button", { name: "SEO" });
		seo.focus();
		fireEvent.keyDown(seo, { key: "ArrowLeft", altKey: true });
		await waitFor(() =>
			expect(
				statusBar()
					.getAllByRole("button")
					.map((button) => button.textContent),
			).toEqual(["SEO", "배포2"]),
		);

		await openDeploy();
		const popup = screen.getByRole("region", { name: "배포" });
		const { right } = popup.getBoundingClientRect();
		await userEvent.click(screen.getByRole("button", { name: "보조 패널 토글" }));
		const side = await screen.findByRole("region", { name: "상세 패널" });
		const box = popup.getBoundingClientRect();
		expect(box.right).toBe(right);
		expect(side.getBoundingClientRect().left).toBeLessThan(box.right);
		expect(popup.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))).toBe(true);
	},
};

/** `source`를 끌어 `target` 한가운데에 놓는다. 6px 넘게 움직여야 끌기가 시작된다. */
async function dragOnto(source: HTMLElement, target: HTMLElement) {
	const from = source.getBoundingClientRect();
	const to = target.getBoundingClientRect();
	const start = { clientX: from.left + from.width / 2, clientY: from.top + from.height / 2 };
	const end = { clientX: to.left + to.width / 2, clientY: to.top + to.height / 2 };
	const pointer = { bubbles: true, isPrimary: true, button: 0 };
	fireEvent.pointerDown(source, { ...pointer, ...start });
	fireEvent.pointerMove(document, { ...pointer, clientX: start.clientX - 10, clientY: start.clientY });
	fireEvent.pointerMove(document, { ...pointer, ...end });
	fireEvent.pointerUp(document, { ...pointer, ...end });
	// `@dnd-kit`이 드래그 종료 뒤 document 캡처에서 click을 막는 정리 타이머와 `swallowClickOfThisPress`가 다음 스토리로 새지 않게 해제까지 기다린다.
	const probe = document.createElement("span");
	document.body.append(probe);
	try {
		await waitFor(() => {
			let passed = false;
			probe.addEventListener(
				"click",
				() => {
					passed = true;
				},
				{ once: true },
			);
			probe.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
			if (!passed) throw new Error("drag click guard active");
		});
	} finally {
		probe.remove();
	}
}

export const DragReorders: Story = {
	name: "ADM-PLG-12 상태 줄의 플러그인 단추를 끌어 놓으면 순서가 바뀌고 브라우저에 저장된다",
	play: async () => {
		const seo = await statusBar().findByRole("button", { name: "SEO" });
		await dragOnto(seo, deployButton());
		const order = () =>
			statusBar()
				.getAllByRole("button")
				.map((button) => button.textContent);
		// ADM-PLG-12.1
		await waitFor(() => expect(order()).toEqual(["SEO", "배포2"]));
		// ADM-PLG-12.2
		expect(JSON.parse(localStorage.getItem(`${SETTINGS_PREFIX}statusBarTools`) ?? "{}").order).toEqual([
			"seo:main",
			"deploy:main",
		]);
	},
};

export const IgnoresLegacyHidden: Story = {
	name: "ADM-PLG-36 이전 버전의 숨김 설정이 localStorage에 남아 있어도 모든 상태 줄 단추가 저장된 순서대로 표시된다",
	beforeEach: () => {
		localStorage.setItem(
			`${SETTINGS_PREFIX}statusBarTools`,
			JSON.stringify({ order: ["seo:main", "deploy:main"], hidden: ["seo:main"] }),
		);
	},
	play: async () => {
		await statusBar().findByRole("button", { name: /^배포/ });
		const labels = statusBar()
			.getAllByRole("button")
			.map((button) => button.textContent);
		// ADM-PLG-36.1
		expect(labels).toEqual(["SEO", "배포2"]);
	},
};

interface InboxApi {
	list(): Promise<{ unread: number }>;
	markRead(): Promise<{ unread: number }>;
}

function InboxPopup({ api }: AdminPluginPopupProps) {
	return (
		<Button
			variant="primary"
			onClick={async () => {
				await api.resource<InboxApi>("inbox").markRead();
				await api.invalidate("inbox");
			}}
		>
			읽음 처리
		</Button>
	);
}

const inboxStatusPlugin = defineAdminPlugin({
	name: "inbox",
	statusBar: [
		{
			id: "main",
			icon: Inbox,
			label: "받은함",
			useBadge(api) {
				const query = useQuery({
					queryKey: ["inbox", "list"],
					queryFn: () => api.resource<InboxApi>("inbox").list(),
				});
				return query.data?.unread;
			},
			Popup: InboxPopup,
		},
	],
});

export const BadgeReadsAndInvalidates: Story = {
	name: "ADM-PLG-14 상태 줄 배지가 서버 데이터를 보여 주고 팝업에서 바꾼 내용이 배지에 바로 반영된다",
	render: () => {
		let unread = 2;
		const client = createMemoryClient({
			pluginHandlers: {
				inbox: {
					list: { kind: "read", handle: () => ({ out: { unread } }) },
					markRead: {
						kind: "write",
						handle: () => {
							const nextUnread = Math.max(0, unread - 1);
							return {
								out: { unread: nextUnread },
								commit: () => {
									unread = nextUnread;
								},
							};
						},
					},
				},
			},
		});
		return <HostDemo plugins={[inboxStatusPlugin]} client={client} />;
	},
	play: async () => {
		const inboxButton = () => statusBar().getByRole("button", { name: /^받은함/ });
		// ADM-PLG-14.1
		await waitFor(() => expect(inboxButton().textContent).toBe("받은함2"));
		await userEvent.click(inboxButton());
		const popup = await screen.findByRole("region", { name: "받은함" });
		await userEvent.click(within(popup).getByRole("button", { name: "읽음 처리" }));
		// ADM-PLG-14.2
		await waitFor(() => expect(inboxButton().textContent).toBe("받은함1"));
	},
};

const brokenBadgePlugin = defineAdminPlugin({
	name: "deploy",
	statusBar: [
		{
			id: "main",
			icon: Rocket,
			label: "배포",
			useBadge() {
				throw new Error("EXPECTED_BADGE_ERROR");
			},
			Popup: () => <p className="m-0">배포 본문</p>,
		},
	],
});

export const IsolatesBadgeError: Story = {
	name: "ADM-PLG-15 상태 줄 배지를 불러오다 오류가 나도 단추와 팝업은 그대로 열린다",
	parameters: ignoreCaughtError("EXPECTED_BADGE_ERROR"),
	args: { plugins: [brokenBadgePlugin, seoPlugin] },
	play: async () => {
		const button = await statusBar().findByRole("button", { name: "배포" });
		// ADM-PLG-15.1
		expect(button.textContent).toBe("배포");
		// ADM-PLG-15.2
		expect(statusBar().getByRole("button", { name: "SEO" })).toBeVisible();
		await userEvent.click(button);
		// ADM-PLG-15.3
		expect(await screen.findByText("배포 본문")).toBeVisible();
	},
};

let popupRecovered = false;
function RecoverablePopup() {
	if (!popupRecovered) throw new Error("EXPECTED_POPUP_ERROR");
	return <p className="m-0">복구된 배포 본문</p>;
}

const recoverablePopupPlugin = defineAdminPlugin({
	name: "deploy",
	statusBar: [{ id: "main", icon: Rocket, label: "배포", Popup: RecoverablePopup }],
});

export const IsolatesPopupErrorAndRecovers: Story = {
	name: "ADM-PLG-16 플러그인 팝업 본문에서 오류가 나면 그 팝업 안에만 오류 안내를 보여 주고 다시 시도로 복구한다",
	parameters: ignoreCaughtError("EXPECTED_POPUP_ERROR"),
	render: () => {
		popupRecovered = false;
		return <HostDemo plugins={[recoverablePopupPlugin, seoPlugin]} />;
	},
	play: async () => {
		await openDeploy();
		// ADM-PLG-16.1
		expect(statusBar().getByRole("button", { name: "SEO" })).toBeVisible();
		const popup = within(deployPopup() as HTMLElement);
		// ADM-PLG-16.2
		expect(popup.getByText("화면을 열지 못했어요")).toBeVisible();
		popupRecovered = true;
		await userEvent.click(popup.getByRole("button", { name: "다시 시도" }));
		// ADM-PLG-16.3
		expect(await popup.findByText("복구된 배포 본문")).toBeVisible();
	},
};

const ownFramePlugin = defineAdminPlugin({
	name: "assistant",
	statusBar: [
		{
			id: "main",
			icon: Rocket,
			label: "도우미",
			frame: "none",
			Popup: ({ onClose }: AdminPluginPopupProps) => {
				if (!popupRecovered) throw new Error("EXPECTED_POPUP_ERROR");
				return <AiChatPanel title="새 대화" empty onClose={onClose} />;
			},
		},
	],
});

export const PopupDrawsItsOwnFrame: Story = {
	name: "회귀: 제 창을 직접 그리는 팝업은 창 하나로 열리고, 오류가 나도 닫을 수 있는 창에 안내를 보여 준다",
	parameters: ignoreCaughtError("EXPECTED_POPUP_ERROR"),
	render: () => {
		popupRecovered = false;
		return <HostDemo plugins={[ownFramePlugin]} />;
	},
	play: async () => {
		const button = await statusBar().findByRole("button", { name: "도우미" });
		const panels = () => document.querySelectorAll('[data-slot="workspace-floating"] [data-slot="floating-panel"]');
		await userEvent.click(button);
		const failed = within(await screen.findByRole("region", { name: "도우미" }));
		expect(failed.getByText("화면을 열지 못했어요")).toBeVisible();
		expect(failed.getByRole("button", { name: "닫기" })).toBeVisible();
		popupRecovered = true;
		await userEvent.click(failed.getByRole("button", { name: "다시 시도" }));
		const popup = within(await screen.findByRole("region", { name: "새 대화" }));
		expect(panels()).toHaveLength(1);
		await userEvent.click(popup.getByRole("button", { name: "닫기" }));
		await waitFor(() => expect(panels()).toHaveLength(0));
		expect(button).toHaveAttribute("aria-pressed", "false");
	},
};

const languagePlugin = defineAdminPlugin({
	name: "language",
	statusBar: [
		{ id: "main", icon: Languages, label: "Language", Popup: ({ api }) => <p className="m-0">언어: {api.language}</p> },
	],
});

export const PopupFollowsLanguage: Story = {
	name: "ADM-PLG-34 플러그인 팝업은 관리자 표시 언어를 따른다",
	args: { plugins: [languagePlugin], language: "en" },
	play: async () => {
		await userEvent.click(await statusBar().findByRole("button", { name: "Language" }));
		const popup = within(await screen.findByRole("region", { name: "Language" }));
		// ADM-PLG-34.1
		expect(popup.getByText("언어: en")).toBeVisible();
	},
};

const historyPlugin = defineAdminPlugin({
	name: "revisions",
	editorViews: [
		{
			id: "history",
			icon: History,
			label: "이력",
			useBadge: () => 3,
			when: (context) => context.screen === "editor",
			Component: () => <p className="m-0">이력 화면</p>,
		},
	],
});

export const EditorViewToggles: Story = {
	name: "ADM-PLG-32 편집기 전체 화면 모드 플러그인은 상태 줄 단추와 배지로 표시되고 누르면 활성 상태가 전환된다",
	args: { plugins: [historyPlugin], initial: "editor" },
	play: async () => {
		const button = await statusBar().findByRole("button", { name: /^이력/ });
		// ADM-PLG-32.1
		expect(button).toHaveTextContent("이력3");
		await userEvent.click(button);
		// ADM-PLG-32.2
		expect(button).toHaveAttribute("aria-pressed", "true");
		await userEvent.click(button);
		// ADM-PLG-32.2
		expect(button).toHaveAttribute("aria-pressed", "false");
	},
};
