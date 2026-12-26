import { Button, Icon, PageHeader, PageShell, Tab, TabList, Tabs, Toast } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { pluginPageRouteKey, resolvePluginToolsTabs } from "../../../entities/plugin/model/pages.ts";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { StatusBarScope, useStatusBarContext } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { keyQueries, schemaQueries, templateQueries } from "../../../entities/schema/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useNotice } from "../../../shared/lib/use-notice.ts";
import { HeaderSearchForm } from "../../../shared/ui/header-search-form.tsx";
import { bodyCollectionsOf, filterAndSortTemplates } from "../model/tools-model.ts";
import type { KeyDialogState } from "./key-dialog.tsx";
import { KeysTab } from "./keys-tab.tsx";
import { PluginToolsTabView } from "./plugin-tools-tab.tsx";
import { TemplatesTab } from "./templates-tab.tsx";

export type BuiltinToolsTab = "keys" | "templates";

export type ToolsActiveTab =
	| { kind: "builtin"; tab: BuiltinToolsTab }
	| { kind: "plugin"; plugin: string; tab: string };

export interface ToolsPageProps {
	activeTab: ToolsActiveTab;
	onSelectTab: (next: ToolsActiveTab) => void;
	onCreateTemplate: () => void;
	onEditTemplate: (id: string) => void;
}

function safePluginRouteKey(plugin: string, tab: string): string | null {
	try {
		return pluginPageRouteKey(plugin, tab);
	} catch {
		return null;
	}
}

function tabValueOf(activeTab: ToolsActiveTab): string {
	if (activeTab.kind === "builtin") return `builtin:${activeTab.tab}`;
	const key = safePluginRouteKey(activeTab.plugin, activeTab.tab);
	return key === null ? "plugin:invalid" : `plugin:${key}`;
}

/** 도구 화면(`#/tools/keys` · `#/tools/templates` · `#/tools/$plugin/$tab`). */
export function ToolsPage(props: ToolsPageProps) {
	return (
		<StatusBarScope>
			<ToolsPageBody {...props} />
		</StatusBarScope>
	);
}

function ToolsPageBody({ activeTab, onSelectTab, onCreateTemplate, onEditTemplate }: ToolsPageProps) {
	const client = useAdminClient();
	const m = useMessages();
	const plugins = usePlugins();
	const pluginTabs = useMemo(() => resolvePluginToolsTabs(plugins), [plugins]);
	const notice = useNotice({ plainMs: 3500, undoMs: 5000 });
	const [keyDialog, setKeyDialog] = useState<KeyDialogState>(null);
	const [templateSearch, setTemplateSearch] = useState("");
	const [templateCollection, setTemplateCollection] = useState<string | null>(null);

	useStatusBarContext({ screen: "other" });

	const keysQuery = useQuery({
		...keyQueries.list(client),
		enabled: activeTab.kind === "builtin" && activeTab.tab === "keys",
	});
	const templatesQuery = useQuery({
		...templateQueries.list(client),
		enabled: activeTab.kind === "builtin" && activeTab.tab === "templates",
	});
	const schemaQuery = useQuery({
		...schemaQueries.get(client),
		enabled: activeTab.kind === "builtin" && activeTab.tab === "templates",
	});

	const hasBodyCollections = useMemo(() => bodyCollectionsOf(schemaQuery.data).length > 0, [schemaQuery.data]);
	const visibleTemplateCount = useMemo(
		() =>
			filterAndSortTemplates(templatesQuery.data ?? [], {
				collection: templateCollection,
				search: templateSearch,
				sort: "updated_at",
				order: "desc",
				collectionLabel: (key) => schemaQuery.data?.collections[key]?.label ?? key,
			}).length,
		[schemaQuery.data, templateCollection, templateSearch, templatesQuery.data],
	);

	const activePluginTab = useMemo(() => {
		if (activeTab.kind !== "plugin") return undefined;
		const key = safePluginRouteKey(activeTab.plugin, activeTab.tab);
		if (key === null) return undefined;
		return pluginTabs.find((item) => item.routeKey === key);
	}, [activeTab, pluginTabs]);

	const meta =
		activeTab.kind === "builtin" && activeTab.tab === "keys"
			? keysQuery.data !== undefined
				? m.keys.count(keysQuery.data.length)
				: undefined
			: activeTab.kind === "builtin" && activeTab.tab === "templates"
				? templatesQuery.data !== undefined
					? m.templates.count(visibleTemplateCount)
					: undefined
				: undefined;

	const headerActions =
		activeTab.kind === "builtin" && activeTab.tab === "keys" ? (
			<Button variant="brand" onClick={() => setKeyDialog({ kind: "create" })}>
				<Icon icon={Plus} size="sm" />
				{m.keys.create}
			</Button>
		) : activeTab.kind === "builtin" && activeTab.tab === "templates" ? (
			<div className="flex items-center gap-2">
				<HeaderSearchForm
					value={templateSearch}
					ariaLabel={m.templates.search}
					placeholder={m.templates.search}
					clearLabel={m.list.searchClose}
					onSubmit={(query) => setTemplateSearch(query)}
				/>
				<Button variant="brand" disabled={schemaQuery.isPending || !hasBodyCollections} onClick={onCreateTemplate}>
					<Icon icon={Plus} size="sm" />
					{m.templates.create}
				</Button>
			</div>
		) : undefined;

	const handleTabChange = (value: unknown) => {
		if (value === "builtin:keys") onSelectTab({ kind: "builtin", tab: "keys" });
		else if (value === "builtin:templates") onSelectTab({ kind: "builtin", tab: "templates" });
		else if (typeof value === "string" && value.startsWith("plugin:")) {
			const routeKey = value.slice("plugin:".length);
			const target = pluginTabs.find((item) => item.routeKey === routeKey);
			if (target !== undefined) onSelectTab({ kind: "plugin", plugin: target.plugin, tab: target.id });
		}
	};

	const notify = (message: string) => notice.show(message);

	return (
		<PageShell
			width="full"
			flushBottom
			header={<PageHeader title={m.nav.tools} meta={meta} actions={headerActions} />}
			tabs={
				<Tabs value={tabValueOf(activeTab)} onValueChange={handleTabChange}>
					<TabList>
						<Tab value="builtin:keys">{m.tools.tabs.keys}</Tab>
						<Tab value="builtin:templates">{m.tools.tabs.templates}</Tab>
						{pluginTabs.map((item) => (
							<Tab key={item.routeKey} value={`plugin:${item.routeKey}`}>
								{item.label}
							</Tab>
						))}
					</TabList>
				</Tabs>
			}
			toast={
				notice.notice ? (
					<Toast>
						<span>{notice.notice.message}</span>
					</Toast>
				) : undefined
			}
		>
			{activeTab.kind === "builtin" && activeTab.tab === "keys" ? (
				<KeysTab dialogState={keyDialog} onDialogChange={setKeyDialog} onNotify={notify} />
			) : activeTab.kind === "builtin" && activeTab.tab === "templates" ? (
				<TemplatesTab
					searchQuery={templateSearch}
					collectionFilter={templateCollection}
					onCollectionFilterChange={setTemplateCollection}
					onClearFilters={() => {
						setTemplateSearch("");
						setTemplateCollection(null);
					}}
					onCreateTemplate={onCreateTemplate}
					onEditTemplate={onEditTemplate}
					onNotify={notify}
				/>
			) : (
				<PluginToolsTabView resolved={activePluginTab} />
			)}
		</PageShell>
	);
}
