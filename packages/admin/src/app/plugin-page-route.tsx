import { EmptyState, MontiMotion, PageShell } from "@monti-cms/ui";
import { useMemo } from "react";
import { usePluginApi } from "../entities/plugin/api/plugin-api.ts";
import { resolvePluginPages } from "../entities/plugin/model/pages.ts";
import { PluginErrorBoundary } from "../entities/plugin/ui/plugin-error-boundary.tsx";
import { usePlugins } from "../entities/plugin/ui/plugins-provider.tsx";
import { useStatusBarContext } from "../entities/plugin/ui/status-bar-scope.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";

// `#/p/$plugin/$page` 경로의 플러그인 페이지 호스트. 유효·무효 경로 모두 상태 줄 맥락을 `"other"`로 맞춘다.

const OTHER_CONTEXT = { screen: "other" } as const;

export function PluginNotFoundView() {
	const m = useMessages();
	useStatusBarContext(OTHER_CONTEXT);
	return (
		<PageShell flushBottom>
			<div className="flex flex-1 items-center justify-center">
				<EmptyState illustration={<MontiMotion state="dizzy" size="xl" />} title={m.plugin.notFoundTitle} />
			</div>
		</PageShell>
	);
}

export function PluginPageView({ plugin, page }: { plugin: string; page: string }) {
	const plugins = usePlugins();
	const api = usePluginApi();
	useStatusBarContext(OTHER_CONTEXT);
	const resolved = useMemo(
		() => resolvePluginPages(plugins).find((item) => item.plugin === plugin && item.id === page),
		[plugins, plugin, page],
	);
	if (resolved === undefined) return <PluginNotFoundView />;
	const { Component } = resolved.page;
	return (
		<PluginErrorBoundary key={resolved.routeKey} fullPage>
			<Component api={api} />
		</PluginErrorBoundary>
	);
}
