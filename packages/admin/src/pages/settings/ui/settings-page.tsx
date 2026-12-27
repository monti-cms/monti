import { PageHeader } from "@monti-cms/ui";
import { useEffect, useMemo, useRef } from "react";
import { resolvePluginSettingsTabs } from "../../../entities/plugin/model/pages.ts";
import { findActivePluginTab, PluginTabbedShell, PluginTabView } from "../../../entities/plugin/ui/plugin-tab-view.tsx";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { StatusBarScope, useStatusBarContext } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useOptionalAppNotice } from "../../../shared/lib/app-notice.tsx";
import type { LeaveGuard } from "../../../shared/lib/leave-guard.ts";
import { useNotice } from "../../../shared/lib/use-notice.ts";
import { AdminTab } from "./admin-tab.tsx";
import { CollectionsTab } from "./collections-tab.tsx";
import { LanguagesTab } from "./languages-tab.tsx";
import { SiteTab } from "./site-tab.tsx";

export type BuiltinSettingsTab = "site" | "languages" | "collections" | "admin";

export type SettingsActiveTab =
	| { kind: "builtin"; tab: BuiltinSettingsTab }
	| { kind: "plugin"; plugin: string; tab: string };

interface SettingsPageProps {
	activeTab: SettingsActiveTab;
	onSelectTab: (next: SettingsActiveTab) => void;
	leaveGuard?: LeaveGuard;
}

/** 설정 화면(`#/settings/$tab` · `#/settings/$plugin/$tab`). */
export function SettingsPage(props: SettingsPageProps) {
	return (
		<StatusBarScope>
			<SettingsPageBody {...props} />
		</StatusBarScope>
	);
}

function SettingsPageBody({ activeTab, onSelectTab, leaveGuard }: SettingsPageProps) {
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

	const width =
		activeTab.kind === "builtin" &&
		(activeTab.tab === "site" || activeTab.tab === "languages" || activeTab.tab === "admin")
			? "content"
			: "full";

	const mountedRef = useRef(true);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);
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
		>
			{activeTab.kind === "builtin" && activeTab.tab === "site" ? (
				<SiteTab onNotify={notify} leaveGuard={leaveGuard} />
			) : activeTab.kind === "builtin" && activeTab.tab === "languages" ? (
				<LanguagesTab onNotify={notify} />
			) : activeTab.kind === "builtin" && activeTab.tab === "collections" ? (
				<CollectionsTab onNotify={notify} />
			) : activeTab.kind === "builtin" && activeTab.tab === "admin" ? (
				<AdminTab onNotify={notify} />
			) : (
				<PluginTabView resolved={activePluginTab} />
			)}
		</PluginTabbedShell>
	);
}
