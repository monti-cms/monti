import { Badge, Banner, Icon, PageHeader } from "@monti-cms/ui";
import { Lock } from "lucide-react";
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
import type { SettingsActiveTab } from "../model/settings-tab.ts";
import { AdminTab } from "./admin-tab.tsx";
import { CollectionsTab } from "./collections/collections-tab.tsx";
import { SaveActions, SaveConfirm } from "./form-actions.tsx";
import { LanguagesTab } from "./languages-tab.tsx";
import { useShellSlot } from "./shell-slot.tsx";
import { SiteTab } from "./site-tab.tsx";
import { useLeaveCheck } from "./use-leave-check.tsx";
import { useMountedRef } from "./use-mounted-ref.ts";
import { useSettingsWork } from "./use-settings-work.ts";

interface SettingsPageProps {
	activeTab: SettingsActiveTab;
	onSelectTab: (next: SettingsActiveTab) => void;
	/** 컬렉션 탭 안의 자리. */
	collectionsLocation?: CollectionsLocation;
	onNavigateCollections: NavigateCollections;
	leaveGuard?: LeaveGuard;
}

const COLLECTIONS_HOME: CollectionsLocation = {};

/** 설정 화면(`/settings/$tab` · `/settings/$plugin/$tab`). 탭을 옮겨도 다시 서지 않아야 통합 초안이 이어진다. */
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

	const sidePanel = useShellSlot();
	const mountedRef = useMountedRef();
	const notify = (message: string) => {
		if (appNotice) appNotice.show(message);
		else if (mountedRef.current) notice.show(message);
	};
	const work = useSettingsWork({
		activeTab,
		location: collectionsLocation,
		onSelectTab,
		onNavigate: onNavigateCollections,
		onNotify: notify,
	});
	const leave = useLeaveCheck(leaveGuard, work.losesWork);
	const isBuiltin = activeTab.kind === "builtin";
	// 개발 서버에서만 고칠 수 있는 탭들. `관리자`와 플러그인 탭은 운영 서버에서도 고친다.
	const isReadOnly = isBuiltin && activeTab.tab !== "admin" && work.config.data?.dev === false;

	return (
		<PluginTabbedShell
			width="content"
			header={
				<PageHeader
					title={m.nav.settings}
					actions={
						isReadOnly ? (
							<Badge icon={<Icon icon={Lock} size="sm" />} hint={m.settings.devOnlyNote}>
								{m.settings.readOnly}
							</Badge>
						) : isBuiltin && work.isDev ? (
							<SaveActions work={work} />
						) : undefined
					}
				/>
			}
			activeTab={activeTab}
			builtinTabs={builtinTabs}
			pluginTabs={pluginTabs}
			onSelectTab={onSelectTab}
			noticeMessage={notice.notice?.message}
			sidePanel={sidePanel.node}
		>
			{isBuiltin && work.message ? (
				<div className="pt-4">
					<Banner tone="error">{work.message}</Banner>
				</div>
			) : null}
			{activeTab.kind === "builtin" && activeTab.tab === "site" ? (
				<SiteTab work={work} />
			) : activeTab.kind === "builtin" && activeTab.tab === "languages" ? (
				<LanguagesTab work={work} />
			) : activeTab.kind === "builtin" && activeTab.tab === "collections" ? (
				<CollectionsTab
					location={collectionsLocation}
					onNavigate={onNavigateCollections}
					work={work}
					panelSlot={sidePanel.slot}
					confirmLeave={leave.confirmLeave}
				/>
			) : activeTab.kind === "builtin" && activeTab.tab === "admin" ? (
				<AdminTab onNotify={notify} confirmLeave={leave.confirmLeave} />
			) : (
				<PluginTabView resolved={activePluginTab} />
			)}
			<SaveConfirm work={work} />
			{leave.dialog}
		</PluginTabbedShell>
	);
}
