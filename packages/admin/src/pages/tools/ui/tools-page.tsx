import { Button, Icon, PageHeader } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { resolvePluginToolsTabs } from "../../../entities/plugin/model/pages.ts";
import { findActivePluginTab, PluginTabbedShell, PluginTabView } from "../../../entities/plugin/ui/plugin-tab-view.tsx";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { StatusBarScope, useStatusBarContext } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { keyQueries, schemaQueries, templateQueries } from "../../../entities/schema/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useLanguage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useNotice } from "../../../shared/lib/use-notice.ts";
import { HeaderSearchForm } from "../../../shared/ui/header-search-form.tsx";
import { bodyCollectionsOf, filterAndSortTemplates } from "../model/tools-model.ts";
import type { KeyDialogState } from "./key-dialog.tsx";
import { KeysTab } from "./keys-tab.tsx";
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

/** 도구 화면(`/tools/keys` · `/tools/templates` · `/tools/$plugin/$tab`). */
export function ToolsPage(props: ToolsPageProps) {
	return (
		<StatusBarScope>
			<ToolsPageBody {...props} />
		</StatusBarScope>
	);
}

function ToolsPageBody({ activeTab, onSelectTab, onCreateTemplate, onEditTemplate }: ToolsPageProps) {
	const client = useAdminClient();
	const language = useLanguage();
	const m = useMessages();
	const plugins = usePlugins();
	const pluginTabs = useMemo(() => resolvePluginToolsTabs(plugins, language), [plugins, language]);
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

	const activePluginTab = useMemo(() => findActivePluginTab(activeTab, pluginTabs), [activeTab, pluginTabs]);
	const builtinTabs = useMemo(
		() =>
			[
				{ id: "keys", label: m.tools.tabs.keys },
				{ id: "templates", label: m.tools.tabs.templates },
			] as const,
		[m.tools.tabs],
	);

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

	const notify = (message: string) => notice.show(message);

	return (
		<PluginTabbedShell
			header={<PageHeader title={m.nav.tools} meta={meta} actions={headerActions} />}
			activeTab={activeTab}
			builtinTabs={builtinTabs}
			pluginTabs={pluginTabs}
			onSelectTab={onSelectTab}
			noticeMessage={notice.notice?.message}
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
				<PluginTabView resolved={activePluginTab} />
			)}
		</PluginTabbedShell>
	);
}
