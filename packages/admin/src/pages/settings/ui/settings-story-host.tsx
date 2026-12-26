import { TooltipProvider } from "@monti-cms/ui";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { AdminPlugin } from "../../../entities/plugin/plugin.ts";
import { PluginsProvider } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { StatusBarFloating } from "../../../entities/plugin/ui/status-bar-floating.tsx";
import { StatusBarProvider, useStatusBarState } from "../../../entities/plugin/ui/status-bar-store.tsx";
import { StatusBarView } from "../../../entities/plugin/ui/status-bar-view.tsx";
import { createStoryQueryClient } from "../../../fixtures/story-helpers.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { createMemoryClient, memoryTransport } from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import { usePref } from "../../../shared/settings/prefs.ts";
import { type SettingsActiveTab, SettingsPage } from "./settings-page.tsx";

export interface SettingsStoryHostProps {
	initialTab?: SettingsActiveTab;
	client?: AdminClient;
	queryClient?: QueryClient;
	plugins?: readonly AdminPlugin[];
	withStatusBar?: boolean;
}

const NO_PLUGINS: readonly AdminPlugin[] = [];

function SettingsStoryInner({ initialTab, withStatusBar }: { initialTab: SettingsActiveTab; withStatusBar: boolean }) {
	const [activeTab, setActiveTab] = useState<SettingsActiveTab>(initialTab);
	const { popup } = useStatusBarState();
	return (
		<div className="relative flex h-dvh flex-col">
			<div className="flex min-h-0 flex-1 flex-col">
				<SettingsPage activeTab={activeTab} onSelectTab={setActiveTab} />
			</div>
			{withStatusBar ? (
				<>
					{popup === null ? null : (
						<div className="absolute end-4 bottom-12 z-40">
							<StatusBarFloating />
						</div>
					)}
					<StatusBarView />
				</>
			) : null}
		</div>
	);
}

/** 설정 화면 스토리 호스트. `screenMode` · `language` 개인 설정과 선택적 공통 상태 줄을 함께 연결한다. */
export function SettingsStoryHost({
	initialTab = { kind: "builtin", tab: "site" },
	client: providedClient,
	queryClient: providedQueryClient,
	plugins = NO_PLUGINS,
	withStatusBar = false,
}: SettingsStoryHostProps) {
	const [client] = useState(() => providedClient ?? createMemoryClient());
	const [queryClient] = useState(() => providedQueryClient ?? createStoryQueryClient());
	const [language] = usePref("language");
	const [screenMode] = usePref("screenMode");

	useEffect(() => {
		const query = matchMedia("(prefers-color-scheme: dark)");
		const apply = () => {
			const theme = screenMode === "system" ? (query.matches ? "dark" : "light") : screenMode;
			document.documentElement.setAttribute("data-theme", theme);
			document.documentElement.style.colorScheme = theme;
		};
		apply();
		query.addEventListener("change", apply);
		return () => query.removeEventListener("change", apply);
	}, [screenMode]);

	return (
		<QueryClientProvider client={queryClient}>
			<AdminClientProvider client={client} transport={memoryTransport}>
				<I18nProvider language={language}>
					<TooltipProvider>
						<PluginsProvider plugins={plugins}>
							<StatusBarProvider>
								<SettingsStoryInner initialTab={initialTab} withStatusBar={withStatusBar} />
							</StatusBarProvider>
						</PluginsProvider>
					</TooltipProvider>
				</I18nProvider>
			</AdminClientProvider>
		</QueryClientProvider>
	);
}
