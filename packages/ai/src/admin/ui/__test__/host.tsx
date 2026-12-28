import type { AdminPlugin } from "@monti-cms/admin";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { onTestFinished, vi } from "vitest";
import { PluginsProvider } from "../../../../../admin/src/entities/plugin/ui/plugins-provider.tsx";
import { StatusBarScope, useStatusBarContext } from "../../../../../admin/src/entities/plugin/ui/status-bar-scope.tsx";
import { createMemoryClient, memoryTransport } from "../../../../../admin/src/shared/api/memory-client.ts";
import { AdminClientProvider, createAdminQueryClient } from "../../../../../admin/src/shared/api/provider.tsx";
import { I18nProvider } from "../../../../../admin/src/shared/i18n/i18n.tsx";
import { type AdminAddress, AdminAddressContext } from "../../../../../admin/src/shared/lib/admin-address.ts";
import "./harness.tsx";

// 관리자의 진짜 상태 줄(`StatusBarFloating`)에 플러그인을 꽂아 띄운다. 관리자 패키지 밖으로 나오지 않는 부품이라 소스에서 바로 가져온다.

const LIST = { screen: "list", collection: "posts" } as const;

function Screen() {
	useStatusBarContext(LIST);
	return null;
}

export function openHost(plugin: AdminPlugin) {
	const navigate = vi.fn<AdminAddress["navigate"]>();
	const address: AdminAddress = { hrefOf: (path) => `/cms${path}`, navigate };
	const container = document.body.appendChild(document.createElement("div"));
	const root = createRoot(container);
	onTestFinished(() => {
		root.unmount();
		container.remove();
	});
	root.render(
		<QueryClientProvider client={createAdminQueryClient()}>
			<AdminClientProvider client={createMemoryClient()} transport={memoryTransport}>
				<I18nProvider language="ko">
					<AdminAddressContext value={address}>
						<PluginsProvider plugins={[plugin]}>
							<div className="flex h-dvh flex-col">
								<StatusBarScope>
									<Screen />
								</StatusBarScope>
							</div>
						</PluginsProvider>
					</AdminAddressContext>
				</I18nProvider>
			</AdminClientProvider>
		</QueryClientProvider>,
	);
	return { navigate };
}
