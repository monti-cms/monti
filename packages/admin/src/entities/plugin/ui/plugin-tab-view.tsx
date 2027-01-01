import {
	EmptyState,
	MontiMotion,
	PageCanvas,
	PageShell,
	type PageShellProps,
	Tab,
	TabList,
	Tabs,
	Toast,
} from "@monti-cms/ui";
import type { ReactNode } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { usePluginApi } from "../api/plugin-api.ts";
import { pluginPageRouteKey, type ResolvedPluginPage } from "../model/pages.ts";
import type { PluginPageSpec } from "../model/types.ts";
import type { AdminPluginSettingsTab, AdminPluginToolsTab } from "../plugin.ts";
import { PluginErrorBoundary } from "./plugin-error-boundary.tsx";

type PageTabSelection<T extends string> = { kind: "builtin"; tab: T } | { kind: "plugin"; plugin: string; tab: string };

interface BuiltinTabOption<T extends string> {
	id: T;
	label: string;
	/** 탭 안에 눈여겨볼 것이 남아 있는지. 열려 있지 않은 동안만 점으로 알린다. */
	dot?: boolean;
	/** 점의 뜻. */
	dotLabel?: string;
}

function safePluginRouteKey(plugin: string, tab: string): string | null {
	try {
		return pluginPageRouteKey(plugin, tab);
	} catch {
		return null;
	}
}

/** 현재 선택된 플러그인 탭 정의를 찾는다. 내장 탭이거나 미등록·잘못된 세그먼트면 `undefined`. */
export function findActivePluginTab<T extends string, P extends PluginPageSpec>(
	activeTab: PageTabSelection<T>,
	pluginTabs: readonly ResolvedPluginPage<P>[],
): ResolvedPluginPage<P> | undefined {
	if (activeTab.kind !== "plugin") return undefined;
	const key = safePluginRouteKey(activeTab.plugin, activeTab.tab);
	if (key === null) return undefined;
	return pluginTabs.find((item) => item.routeKey === key);
}

/** 도구·설정 화면의 공통 탭 Shell(내장 탭 + 플러그인 탭 + 공지 토스트). */
export function PluginTabbedShell<T extends string, P extends PluginPageSpec>({
	header,
	activeTab,
	builtinTabs,
	pluginTabs,
	onSelectTab,
	noticeMessage,
	sidePanel,
	width,
	children,
}: {
	header: ReactNode;
	activeTab: PageTabSelection<T>;
	builtinTabs: readonly BuiltinTabOption<T>[];
	pluginTabs: readonly ResolvedPluginPage<P>[];
	onSelectTab: (next: PageTabSelection<T>) => void;
	noticeMessage: string | undefined;
	/** 본문 오른쪽에 서는 패널. */
	sidePanel?: ReactNode;
	/** 화면의 폭(`PageShell`). 생략하면 폭을 다 쓴다. */
	width?: PageShellProps["width"];
	children: ReactNode;
}) {
	return (
		<PageShell
			flushBottom
			width={width}
			sidePanel={sidePanel}
			header={header}
			tabs={
				<PluginTabsBar
					activeTab={activeTab}
					builtinTabs={builtinTabs}
					pluginTabs={pluginTabs}
					onSelectTab={onSelectTab}
				/>
			}
			toast={
				noticeMessage !== undefined ? (
					<Toast>
						<span>{noticeMessage}</span>
					</Toast>
				) : undefined
			}
		>
			{children}
		</PageShell>
	);
}

/** 도구·설정 화면의 공통 탭 줄(내장 탭 뒤 등록된 플러그인 탭). */
function PluginTabsBar<T extends string, P extends PluginPageSpec>({
	activeTab,
	builtinTabs,
	pluginTabs,
	onSelectTab,
}: {
	activeTab: PageTabSelection<T>;
	builtinTabs: readonly BuiltinTabOption<T>[];
	pluginTabs: readonly ResolvedPluginPage<P>[];
	onSelectTab: (next: PageTabSelection<T>) => void;
}) {
	const value =
		activeTab.kind === "builtin"
			? `builtin:${activeTab.tab}`
			: (() => {
					const key = safePluginRouteKey(activeTab.plugin, activeTab.tab);
					return key === null ? "plugin:invalid" : `plugin:${key}`;
				})();

	const handleChange = (next: unknown) => {
		if (typeof next !== "string") return;
		if (next.startsWith("builtin:")) {
			const id = next.slice("builtin:".length);
			const builtin = builtinTabs.find((item) => item.id === id);
			if (builtin !== undefined) onSelectTab({ kind: "builtin", tab: builtin.id });
			return;
		}
		if (next.startsWith("plugin:")) {
			const routeKey = next.slice("plugin:".length);
			const target = pluginTabs.find((item) => item.routeKey === routeKey);
			if (target !== undefined) onSelectTab({ kind: "plugin", plugin: target.plugin, tab: target.id });
		}
	};

	return (
		<Tabs value={value} onValueChange={handleChange}>
			<TabList>
				{builtinTabs.map(({ id, label, dot, dotLabel }) => (
					<Tab key={id} value={`builtin:${id}`} dot={dot && value !== `builtin:${id}`} dotLabel={dotLabel}>
						{label}
					</Tab>
				))}
				{pluginTabs.map((item) => (
					<Tab key={item.routeKey} value={`plugin:${item.routeKey}`}>
						{item.label}
					</Tab>
				))}
			</TabList>
		</Tabs>
	);
}

interface PluginTabViewProps {
	resolved: ResolvedPluginPage<AdminPluginToolsTab | AdminPluginSettingsTab> | undefined;
}

/** 도구·설정 화면의 플러그인 탭 본문. 없는 탭은 안내 화면을, 렌더 오류는 `PluginErrorBoundary`로 격리한다. */
export function PluginTabView({ resolved }: PluginTabViewProps) {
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
			{/* 탭이 본문에 남은 높이를 이어받아, 탭 안의 빈 상태가 `flex-1`로 화면 가운데에 선다. */}
			<div className="flex flex-1 flex-col pt-4">
				<TabComponent api={api} />
			</div>
		</PluginErrorBoundary>
	);
}
