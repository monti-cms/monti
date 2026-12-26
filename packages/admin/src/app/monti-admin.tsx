import { TooltipProvider } from "@monti-cms/ui";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type RouterHistory, RouterProvider } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { AiDockProvider } from "../entities/ai/api/ai-dock.tsx";
import type { AdminPlugin } from "../entities/plugin/plugin.ts";
import { PluginsProvider } from "../entities/plugin/ui/plugins-provider.tsx";
import { sessionQueries } from "../entities/session/api/queries.ts";
import { type ConversationScript, conversationOf } from "../fixtures/conversation.ts";
import { scenarioOf } from "../fixtures/scenarios.ts";
import type { AdminClient } from "../shared/api/client.ts";
import { createMemoryClient, memoryTransport } from "../shared/api/memory-client.ts";
import { AdminClientProvider, createAdminQueryClient } from "../shared/api/provider.tsx";
import { I18nProvider } from "../shared/i18n/i18n.tsx";
import { AppNoticeProvider } from "../shared/lib/app-notice.tsx";
import { usePref } from "../shared/settings/prefs.ts";
import { createAdminRouter } from "./routes.tsx";

/** 주소의 `?delay=<ms>`: 메모리 클라이언트의 응답 지연. 없거나 숫자가 아니면 0. */
function delayOf(search: string): number {
	const value = Number(new URLSearchParams(search).get("delay"));
	return Number.isFinite(value) && value > 0 ? value : 0;
}

/** 주소의 `?signedOut=1`: 로그아웃 상태로 데모를 시작한다(로그인 화면 확인용). */
function signedOutOf(search: string): boolean {
	return new URLSearchParams(search).get("signedOut") === "1";
}

/** 주소의 `?dev=0`: 운영 서버(읽기 전용 설정) 모드로 데모를 시작한다. */
function devModeOf(search: string): boolean {
	return new URLSearchParams(search).get("dev") !== "0";
}

/** 데모 데이터 한 벌: 주소의 `?scenario=` · `?delay=` · `?signedOut=` · `?dev=`로 고른 메모리 클라이언트와 그 대본, 그리고 쿼리 캐시. */
function createDemo(search: string) {
	const scenario = scenarioOf(search);
	return {
		client: createMemoryClient({
			scenario,
			dev: devModeOf(search),
			delayMs: delayOf(search),
			signedIn: !signedOutOf(search),
		}),
		script: conversationOf(scenario),
		queryClient: createAdminQueryClient(),
	};
}

/** 화면 모드를 html의 `data-theme`에 건다(시스템이면 시스템의 모드를 따른다). */
function useScreenMode(mode: "system" | "light" | "dark") {
	useEffect(() => {
		const query = matchMedia("(prefers-color-scheme: dark)");
		const apply = () => {
			const theme = mode === "system" ? (query.matches ? "dark" : "light") : mode;
			document.documentElement.setAttribute("data-theme", theme);
			document.documentElement.style.colorScheme = theme;
		};
		apply();
		query.addEventListener("change", apply);
		return () => query.removeEventListener("change", apply);
	}, [mode]);
}

export interface MontiAdminProps {
	/** 상태 줄 단추 · 팝업과 글쓰기 진단을 더하는 화면 확장 플러그인. */
	plugins?: readonly AdminPlugin[];
}

const NO_PLUGINS: readonly AdminPlugin[] = [];

export interface MontiAdminAppProps {
	client: AdminClient;
	queryClient: QueryClient;
	script: ConversationScript;
	history?: RouterHistory;
	plugins?: readonly AdminPlugin[];
}

/** 클라이언트·쿼리 캐시·히스토리를 주입받아 전체 관리자 앱을 마운트한다(`MontiAdmin`과 앱 통합 스토리가 함께 쓴다). */
export function MontiAdminApp({ client, queryClient, script, history, plugins = NO_PLUGINS }: MontiAdminAppProps) {
	const [router] = useState(() => createAdminRouter(history));
	const [language] = usePref("language");
	const [screenMode] = usePref("screenMode");
	useScreenMode(screenMode);
	const handleUnauthorized = useCallback(() => {
		const cached = queryClient.getQueryData<{ admin: unknown }>(sessionQueries.currentKey);
		if (cached?.admin != null) void queryClient.invalidateQueries({ queryKey: sessionQueries.all });
	}, [queryClient]);
	return (
		<QueryClientProvider client={queryClient}>
			<AdminClientProvider client={client} transport={memoryTransport} onUnauthorized={handleUnauthorized}>
				<I18nProvider language={language}>
					<TooltipProvider>
						<AiDockProvider script={script}>
							<PluginsProvider plugins={plugins}>
								<AppNoticeProvider>
									<RouterProvider router={router} />
								</AppNoticeProvider>
							</PluginsProvider>
						</AiDockProvider>
					</TooltipProvider>
				</I18nProvider>
			</AdminClientProvider>
		</QueryClientProvider>
	);
}

/**
 * 관리자 앱 한 벌(데모): 해시 라우터, 말, 개인 설정, 데이터 클라이언트와 쿼리 캐시, 그리고 라우터 바깥의 Monti AI 상태(화면을
 * 오가도 대화가 남는다). 데이터는 주소의 `?scenario=default|extreme|empty`로 고른 메모리 픽스처이고, `?delay=<ms>`로 응답을 늦출 수
 * 있다. 사이트(예: `@monti-cms/next`)는 이것 하나를 페이지에 놓는다.
 */
export function MontiAdmin({ plugins = NO_PLUGINS }: MontiAdminProps) {
	const [demo] = useState(() => createDemo(window.location.search));
	return <MontiAdminApp client={demo.client} queryClient={demo.queryClient} script={demo.script} plugins={plugins} />;
}
