import { EmptyState, MontiMotion, PageShell } from "@monti-cms/ui";
import { useMemo } from "react";
import { usePluginApi } from "../entities/plugin/api/plugin-api.ts";
import { resolvePluginPages } from "../entities/plugin/model/pages.ts";
import { PluginErrorBoundary } from "../entities/plugin/ui/plugin-error-boundary.tsx";
import { usePlugins } from "../entities/plugin/ui/plugins-provider.tsx";
import { useStatusBarContext } from "../entities/plugin/ui/status-bar-scope.tsx";
import { UnsavedGuardProvider } from "../entities/plugin/ui/unsaved-guard.tsx";
import { useLanguage, useMessages } from "../shared/i18n/i18n.tsx";
import type { LeaveGuard } from "../shared/lib/leave-guard.ts";

// `/p/$plugin/$page` 경로의 플러그인 페이지 호스트. 유효·무효 경로 모두 상태 줄 맥락을 `"other"`로 맞춘다.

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

export function PluginPageView({
	plugin,
	page,
	search,
	leaveGuard,
}: {
	plugin: string;
	page: string;
	/** 지금 주소의 쿼리 문자열. */
	search: string;
	/** 페이지에 저장하지 않은 변경이 있으면 라우터가 떠나기 전에 묻게 한다. */
	leaveGuard: LeaveGuard;
}) {
	const plugins = usePlugins();
	const language = useLanguage();
	const api = usePluginApi();
	useStatusBarContext(OTHER_CONTEXT);
	const resolved = useMemo(
		() => resolvePluginPages(plugins, language).find((item) => item.plugin === plugin && item.id === page),
		[plugins, language, plugin, page],
	);
	if (resolved === undefined) return <PluginNotFoundView />;
	const { Component } = resolved.page;
	return (
		<PluginErrorBoundary key={resolved.routeKey} fullPage>
			<UnsavedGuardProvider leaveGuard={leaveGuard}>
				<Component api={api} search={search} />
			</UnsavedGuardProvider>
		</PluginErrorBoundary>
	);
}
