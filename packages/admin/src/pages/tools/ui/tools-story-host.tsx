import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import type { AdminPlugin } from "../../../entities/plugin/plugin.ts";
import { PluginsProvider } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { createStoryQueryClient } from "../../../fixtures/story-helpers.ts";
import { type MemoryClient, memoryTransport } from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import { I18nProvider, type Language } from "../../../shared/i18n/i18n.tsx";
import { type ToolsActiveTab, ToolsPage } from "./tools-page.tsx";

export interface ToolsStoryHostProps {
	client: MemoryClient;
	queryClient?: QueryClient;
	plugins?: readonly AdminPlugin[];
	initialTab: ToolsActiveTab;
	language?: Language;
	onCreateTemplate?: () => void;
	onEditTemplate?: (id: string) => void;
}

/** 도구 화면 스토리 공통 호스트(`API 키` · `템플릿` · 플러그인 도구 탭). */
export function ToolsStoryHost({
	client,
	queryClient: providedQueryClient,
	plugins = [],
	initialTab,
	language = "ko",
	onCreateTemplate = () => undefined,
	onEditTemplate = () => undefined,
}: ToolsStoryHostProps) {
	const [tab, setTab] = useState<ToolsActiveTab>(initialTab);
	const [queryClient] = useState(() => providedQueryClient ?? createStoryQueryClient());
	return (
		<I18nProvider language={language}>
			<QueryClientProvider client={queryClient}>
				<AdminClientProvider client={client} transport={memoryTransport}>
					<PluginsProvider plugins={plugins}>
						<div className="flex h-screen flex-col">
							<ToolsPage
								activeTab={tab}
								onSelectTab={setTab}
								onCreateTemplate={onCreateTemplate}
								onEditTemplate={onEditTemplate}
							/>
						</div>
					</PluginsProvider>
				</AdminClientProvider>
			</QueryClientProvider>
		</I18nProvider>
	);
}
