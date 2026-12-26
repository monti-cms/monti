import { EmptyState, MontiMotion, PageCanvas } from "@monti-cms/ui";
import { usePluginApi } from "../../../entities/plugin/api/plugin-api.ts";
import type { ResolvedPluginPage } from "../../../entities/plugin/model/pages.ts";
import type { AdminPluginToolsTab } from "../../../entities/plugin/plugin.ts";
import { PluginErrorBoundary } from "../../../entities/plugin/ui/plugin-error-boundary.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface PluginToolsTabViewProps {
	resolved: ResolvedPluginPage<AdminPluginToolsTab> | undefined;
}

/** 도구 화면의 플러그인 탭 본문. 없는 탭은 안내 화면을, 렌더 오류는 `PluginErrorBoundary`로 격리한다. */
export function PluginToolsTabView({ resolved }: PluginToolsTabViewProps) {
	const m = useMessages();
	const api = usePluginApi();

	if (resolved === undefined) {
		return (
			<PageCanvas>
				<div className="flex min-h-60 flex-1 items-center justify-center py-20">
					<EmptyState illustration={<MontiMotion state="dizzy" size="xl" />} title={m.plugin.notFoundTitle} />
				</div>
			</PageCanvas>
		);
	}

	const TabComponent = resolved.page.Component;
	return (
		<PluginErrorBoundary key={resolved.routeKey}>
			<div className="pt-4">
				<TabComponent api={api} />
			</div>
		</PluginErrorBoundary>
	);
}
