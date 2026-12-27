import { PageHeader } from "@monti-cms/ui";
import { useMemo } from "react";
import { resolvePluginSettingsTabs } from "../../../entities/plugin/model/pages.ts";
import { findActivePluginTab, PluginTabbedShell, PluginTabView } from "../../../entities/plugin/ui/plugin-tab-view.tsx";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { StatusBarScope, useStatusBarContext } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useOptionalAppNotice } from "../../../shared/lib/app-notice.tsx";
import type { LeaveGuard } from "../../../shared/lib/leave-guard.ts";
import { useNotice } from "../../../shared/lib/use-notice.ts";
import type { CollectionsLocation, NavigateCollections } from "../model/collections-location.ts";
import { AdminTab } from "./admin-tab.tsx";
import { CollectionsTab } from "./collections/collections-tab.tsx";
import { useSidePanelSlot } from "./collections/side-panel-slot.tsx";
import { LanguagesTab } from "./languages-tab.tsx";
import { SiteTab } from "./site-tab.tsx";
import { useMountedRef } from "./use-mounted-ref.ts";

export type BuiltinSettingsTab = "site" | "languages" | "collections" | "admin";

export type SettingsActiveTab =
	| { kind: "builtin"; tab: BuiltinSettingsTab }
	| { kind: "plugin"; plugin: string; tab: string };

interface SettingsPageProps {
	activeTab: SettingsActiveTab;
	onSelectTab: (next: SettingsActiveTab) => void;
	/** 컬렉션 탭 안의 자리. */
	collectionsLocation?: CollectionsLocation;
	onNavigateCollections: NavigateCollections;
	leaveGuard?: LeaveGuard;
}

const COLLECTIONS_HOME: CollectionsLocation = {};

/** 설정 화면(`#/settings/$tab` · `#/settings/$plugin/$tab`). */
export function SettingsPage(props: SettingsPageProps) {
	return (
		<StatusBarScope>
			<SettingsPageBody {...props} />
		</StatusBarScope>
	);
}

function SettingsPageBody({
	activeTab,
	onSelectTab,
	collectionsLocation = COLLECTIONS_HOME,
	onNavigateCollections,
	leaveGuard,
}: SettingsPageProps) {
	const m = useMessages();
	const plugins = usePlugins();
	const pluginTabs = useMemo(() => resolvePluginSettingsTabs(plugins), [plugins]);
	const appNotice = useOptionalAppNotice();
	const notice = useNotice({ plainMs: 3500, undoMs: 5000 });

	useStatusBarContext({ screen: "other" });

	const activePluginTab = useMemo(() => findActivePluginTab(activeTab, pluginTabs), [activeTab, pluginTabs]);
	const builtinTabs = useMemo(
		() =>
			[
				{ id: "site", label: m.settings.tabs.site },
				{ id: "languages", label: m.settings.tabs.languages },
				{ id: "collections", label: m.settings.tabs.collections },
				{ id: "admin", label: m.settings.tabs.admin },
			] as const,
		[m.settings.tabs],
	);

	// 플러그인 탭만 화면 폭을 다 쓴다.
	const width = activeTab.kind === "builtin" ? "content" : "full";
	const { sidePanel, slot } = useSidePanelSlot();

	const mountedRef = useMountedRef();
	const notify = (message: string) => {
		if (appNotice) appNotice.show(message);
		else if (mountedRef.current) notice.show(message);
	};

	return (
		<PluginTabbedShell
			width={width}
			header={<PageHeader title={m.nav.settings} />}
			activeTab={activeTab}
			builtinTabs={builtinTabs}
			pluginTabs={pluginTabs}
			onSelectTab={onSelectTab}
			noticeMessage={notice.notice?.message}
			sidePanel={sidePanel}
		>
			{activeTab.kind === "builtin" && activeTab.tab === "site" ? (
				<SiteTab onNotify={notify} leaveGuard={leaveGuard} />
			) : activeTab.kind === "builtin" && activeTab.tab === "languages" ? (
				<LanguagesTab onNotify={notify} />
			) : activeTab.kind === "builtin" && activeTab.tab === "collections" ? (
				<CollectionsTab
					location={collectionsLocation}
					onNavigate={onNavigateCollections}
					onNotify={notify}
					leaveGuard={leaveGuard}
					slot={slot}
				/>
			) : activeTab.kind === "builtin" && activeTab.tab === "admin" ? (
				<AdminTab onNotify={notify} />
			) : (
				<PluginTabView resolved={activePluginTab} />
			)}
		</PluginTabbedShell>
	);
}
