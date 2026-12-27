import { TooltipProvider } from "@monti-cms/ui";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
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
import type { LeaveCheck, LeaveGuard } from "../../../shared/lib/leave-guard.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import type { CollectionsLocation } from "../model/collections-location.ts";
import { type SettingsActiveTab, SettingsPage } from "./settings-page.tsx";

export interface SettingsStoryHostProps {
	initialTab?: SettingsActiveTab;
	/** 주면 컬렉션 탭의 그 자리에서 시작한다. */
	initialCollections?: CollectionsLocation;
	client?: AdminClient;
	queryClient?: QueryClient;
	plugins?: readonly AdminPlugin[];
	withStatusBar?: boolean;
}

const NO_PLUGINS: readonly AdminPlugin[] = [];

/** 라우터 없이 화면의 자리를 상태로 쥔다. 앱처럼 저장하지 않은 것이 있으면 화면에 먼저 묻고 옮긴다. */
function useStoryLocation(initialTab: SettingsActiveTab, initialCollections: CollectionsLocation | undefined) {
	const [activeTab, setActiveTab] = useState<SettingsActiveTab>(
		initialCollections ? { kind: "builtin", tab: "collections" } : initialTab,
	);
	const [collectionsLocation, setCollectionsLocation] = useState<CollectionsLocation>(initialCollections ?? {});
	const watched = useRef<LeaveCheck | null>(null);
	const [leaveGuard] = useState<LeaveGuard>(() => ({
		watch: (check) => {
			watched.current = check;
			return () => {
				if (watched.current === check) watched.current = null;
			};
		},
	}));
	const leave = async (go: () => void, force = false) => {
		const check = watched.current;
		if (force || !check?.losesWork() || (await check.confirmLeave())) go();
	};
	return {
		activeTab,
		onSelectTab: (next: SettingsActiveTab) => void leave(() => setActiveTab(next)),
		collectionsLocation,
		onNavigateCollections: (next: CollectionsLocation, options?: { force?: boolean }) =>
			void leave(() => setCollectionsLocation(next), options?.force),
		leaveGuard,
	};
}

function SettingsStoryInner({
	initialTab,
	initialCollections,
	withStatusBar,
}: {
	initialTab: SettingsActiveTab;
	initialCollections?: CollectionsLocation;
	withStatusBar: boolean;
}) {
	const place = useStoryLocation(initialTab, initialCollections);
	const { popup } = useStatusBarState();
	return (
		<div className="relative flex h-dvh flex-col">
			<div className="flex min-h-0 flex-1 flex-col">
				<SettingsPage {...place} />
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
	initialCollections,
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
								<SettingsStoryInner
									initialTab={initialTab}
									initialCollections={initialCollections}
									withStatusBar={withStatusBar}
								/>
							</StatusBarProvider>
						</PluginsProvider>
					</TooltipProvider>
				</I18nProvider>
			</AdminClientProvider>
		</QueryClientProvider>
	);
}
