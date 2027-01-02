import type { AdminPlugin, AdminPluginApi } from "@monti-cms/admin";
import { TooltipProvider, WorkspaceShell } from "@monti-cms/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { beforeEach, onTestFinished, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createAiAdminPlugin } from "../../index.ts";
import type { StoredKey } from "../../model/keys.ts";
import { ANTHROPIC, type FakeAi, type FakeRun, OPENAI } from "./fake-ai.ts";
import "../../../../dev/styles.css";

// AI 화면을 진짜 브라우저에 띄우는 도구. 호스트 대신 가짜 `api`를 건네고, 화면을 바꿔도 플러그인 인스턴스는 그대로다.

const key = (id: string, service: string, name: string): StoredKey => ({
	id,
	service,
	name,
	last4: "1a2b",
	base_url: null,
});
export const OPENAI_KEY = key(OPENAI, "openai", "블로그용");
const ANTHROPIC_KEY = key(ANTHROPIC, "anthropic", "번역용");
export const GITHUB_KEY = key("key-github", "github", "배포용");

/** 서버가 등록한 키 서비스들. `github`만 AI 플러그인의 것이 아니다. */
const SERVICES = [
	{ service: "openai", label: "OpenAI", plugin: "@monti-cms/ai" },
	{ service: "anthropic", label: "Anthropic", plugin: "@monti-cms/ai" },
	{ service: "github", label: "GitHub", plugin: "@monti-cms/other" },
];

type View = "agent" | "popup" | "settings";

// 관리자는 데스크톱 화면이다.
beforeEach(() => page.viewport(1440, 900));

/** 화면이 다 그려질 만큼 기다린다. `일어나지 않는다`를 확인하기 전에 쓴다. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 80));

export const pluginOf = (ai: FakeAi) => createAiAdminPlugin({ client: ai.client });

/** 플러그인의 화면 하나와 배지 둘을 띄운다. */
export function open(plugin: AdminPlugin, view: View, language: AdminPluginApi["language"] = "ko") {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const invalidate = vi.fn<AdminPluginApi["invalidate"]>(async () => undefined);
	const listKeys = vi.fn(async () => [OPENAI_KEY, ANTHROPIC_KEY, GITHUB_KEY]);
	const listServices = vi.fn(async () => SERVICES);
	const navigate = vi.fn<AdminPluginApi["navigate"]>();
	const missing = async () => {
		throw new Error("없는 작업이다");
	};
	const api: AdminPluginApi = {
		language,
		invalidate,
		replaceEntry: missing,
		uploadMedia: missing,
		insertBodyBlocks: () => false,
		openStatusBar: () => {},
		href: (to) => `/cms${to}`,
		navigate,
		resource: ((name: string) =>
			name === "keys"
				? { list: listKeys, services: listServices }
				: { get: missing, list: missing }) as unknown as AdminPluginApi["resource"],
	};
	const context = { screen: "list", collection: "posts" } as const;
	const onClose = vi.fn();
	const [statusItem] = plugin.statusBar ?? [];
	const [agentPage] = plugin.pages ?? [];
	const [settingsTab] = plugin.settingsTabs ?? [];
	if (!statusItem || !("Popup" in statusItem) || !agentPage || !settingsTab)
		throw new Error("AI 화면이 등록되어 있지 않다");
	const badges: { status: unknown; page: unknown } = { status: null, page: null };
	function Badges() {
		badges.status = statusItem.useBadge?.(api, context);
		badges.page = agentPage.useBadge?.(api);
		return null;
	}
	const container = document.body.appendChild(document.createElement("div"));
	const root = createRoot(container);
	const show = (next: View) => {
		const { Popup } = statusItem;
		const screens = {
			agent: <agentPage.Component api={api} />,
			popup: null,
			settings: <settingsTab.Component api={api} />,
		};
		root.render(
			<QueryClientProvider client={queryClient}>
				<TooltipProvider>
					<Badges />
					<WorkspaceShell
						floatingPanel={next === "popup" ? <Popup context={context} api={api} onClose={onClose} /> : undefined}
					>
						{screens[next]}
					</WorkspaceShell>
				</TooltipProvider>
			</QueryClientProvider>,
		);
	};
	onTestFinished(() => {
		root.unmount();
		container.remove();
	});
	/** 세션이 끝난 호스트처럼 보호된 화면을 내리고 그 캐시를 비운다. 다음 세션은 `show`로 시작한다. */
	const endSession = async () => {
		root.render(null);
		await vi.waitUntil(() => container.childElementCount === 0);
		await settle();
		queryClient.removeQueries({ type: "inactive", predicate: (query) => query.queryKey[0] !== "session" });
	};
	show(view);
	return { badges, endSession, invalidate, listKeys, listServices, navigate, onClose, queryClient, show };
}

/** 이름이 같은 단추. */
export const button = (name: string) => page.getByRole("button", { name, exact: true });
export const input = () => page.getByRole("textbox", { name: "메시지" });

/** 입력칸에 쓰고 보낸다. */
export async function send(text: string): Promise<void> {
	await input().fill(text);
	await button("보내기").click();
}

/** `count`번째 실행 요청. 올 때까지 기다린다. */
export function runAt({ runs }: FakeAi, count: number): Promise<FakeRun> {
	return vi.waitFor(() => {
		const run = runs[count - 1];
		if (run === undefined) throw new Error(`실행 요청이 ${runs.length}번뿐이다`);
		return run;
	});
}

/** 대화 칸에 보이는 글. */
export const threadText = () => document.querySelector('[data-slot="message-scroller-content"]')?.textContent ?? "";
/** 화면에 보이는 글 전체. */
export const screenText = () => document.body.textContent ?? "";
export const alertText = () => page.getByRole("alert").first().element().textContent;

export const cards = () => [...document.querySelectorAll<HTMLElement>('[data-slot="tool-approval"]')];
export const cardStatuses = () => cards().map((card) => card.dataset.status);
/** `count`번째 승인 상자의 단추. */
export const cardButton = (name: "승인" | "거절", count = 1) => button(name).nth(count - 1);

/** 지난 대화 목록의 대화 이름들, 위에서부터. */
export const titles = () =>
	[...document.querySelectorAll('[data-slot="conversation-list-item"] > button > span:first-child')].map(
		(title) => title.textContent,
	);
export const row = (title: string) =>
	page.getByRole("list", { name: "지난 대화" }).getByRole("button", { name: new RegExp(`^${title} (?!삭제)`) });
export const deleteButton = (title: string) => button(`${title} 삭제`);

/** 대화의 삭제 단추를 누르고 확인 창이 열릴 때까지 기다린다. */
export async function askDelete(title: string): Promise<void> {
	await row(title).hover();
	await deleteButton(title).click();
	await page.getByRole("alertdialog").findElement();
}
export const confirmDelete = () => page.getByRole("alertdialog").getByRole("button", { name: "삭제" });

/** 설정 탭의 고르기 칸. */
export const select = (name: "AI 키" | "모델") => page.getByRole("combobox", { name, exact: true });
export async function pick(name: "AI 키" | "모델", option: string | RegExp): Promise<void> {
	await select(name).click();
	await page.getByRole("option", { name: option }).click();
}
/** 고르기 칸을 열어 보기들의 이름을 읽고 닫는다. */
export async function optionsOf(name: "AI 키" | "모델"): Promise<(string | null)[]> {
	await select(name).click();
	await page.getByRole("option").first().findElement();
	const names = page
		.getByRole("option")
		.elements()
		.map((option) => option.textContent);
	await userEvent.keyboard("{Escape}");
	return names;
}
