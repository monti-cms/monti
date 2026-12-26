import { type AnyRoute, createRoute, redirect, useRouter } from "@tanstack/react-router";
import { type BuiltinSettingsTab, type SettingsActiveTab, SettingsPage } from "../pages/settings/index.ts";
import { SETTINGS_TABS, tabOf } from "./search.ts";
import { useUnsavedRouteGuard } from "./unsaved-route-guard.tsx";

// `#/settings/*` 라우트 묶음: `SettingsPage`를 라우터 이동 · 미저장 이탈 보호에 연결한다.

function useSettingsRouteNavigation() {
	const router = useRouter();
	return {
		onSelectTab: (next: SettingsActiveTab) => {
			if (next.kind === "builtin") {
				void router.navigate({ to: "/settings/$tab", params: { tab: next.tab } });
			} else {
				void router.navigate({ to: "/settings/$plugin/$tab", params: { plugin: next.plugin, tab: next.tab } });
			}
		},
	};
}

function SettingsBuiltinRouteView({ tab }: { tab: BuiltinSettingsTab }) {
	const nav = useSettingsRouteNavigation();
	const navGuard = useUnsavedRouteGuard();
	return <SettingsPage activeTab={{ kind: "builtin", tab }} {...nav} leaveGuard={navGuard.guard} />;
}

function SettingsPluginRouteView({ plugin, tab }: { plugin: string; tab: string }) {
	const nav = useSettingsRouteNavigation();
	return <SettingsPage activeTab={{ kind: "plugin", plugin, tab }} {...nav} />;
}

/** `#/settings` · `#/settings/$tab` · `#/settings/$plugin/$tab` 라우트를 만든다. 3단 이상 추가 세그먼트는 루트 안내 화면으로 보낸다. */
export function createSettingsRoutes<Parent extends AnyRoute>(parent: Parent) {
	const settingsIndex = createRoute({
		getParentRoute: () => parent,
		path: "settings",
		beforeLoad: () => {
			throw redirect({ to: "/settings/$tab", params: { tab: "site" } });
		},
	});
	const settings = createRoute({
		getParentRoute: () => parent,
		path: "settings/$tab",
		beforeLoad: ({ params }) => {
			if (tabOf(SETTINGS_TABS, params.tab) === undefined) {
				throw redirect({ to: "/settings/$tab", params: { tab: "site" } });
			}
		},
		component: () => {
			const { tab } = settings.useParams() as { tab: BuiltinSettingsTab };
			return <SettingsBuiltinRouteView tab={tab} />;
		},
	});
	const settingsPluginTab = createRoute({
		getParentRoute: () => parent,
		path: "settings/$plugin/$tab",
		component: () => {
			const { plugin, tab } = settingsPluginTab.useParams() as { plugin: string; tab: string };
			return <SettingsPluginRouteView plugin={plugin} tab={tab} />;
		},
	});
	return [settingsIndex, settings, settingsPluginTab] as const;
}
