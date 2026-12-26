import { type AnyRoute, createRoute, redirect, useRouter } from "@tanstack/react-router";
import { TemplateEditorPage } from "../pages/editor/index.ts";
import { type BuiltinToolsTab, type ToolsActiveTab, ToolsPage } from "../pages/tools/index.ts";
import { TOOLS_TABS, tabOf } from "./search.ts";
import { useUnsavedRouteGuard } from "./unsaved-route-guard.tsx";

// `#/tools/*` 라우트 묶음: `ToolsPage`와 `TemplateEditorPage`를 라우터 이동·이탈 보호에 연결한다.

function useToolsRouteNavigation() {
	const router = useRouter();
	return {
		onSelectTab: (next: ToolsActiveTab) => {
			if (next.kind === "builtin") {
				void router.navigate({ to: "/tools/$tab", params: { tab: next.tab } });
			} else {
				void router.navigate({ to: "/tools/$plugin/$tab", params: { plugin: next.plugin, tab: next.tab } });
			}
		},
		onCreateTemplate: () => void router.navigate({ to: "/tools/templates/$id", params: { id: "new" } }),
		onEditTemplate: (id: string) => void router.navigate({ to: "/tools/templates/$id", params: { id } }),
	};
}

function ToolsBuiltinRouteView({ tab }: { tab: BuiltinToolsTab }) {
	const nav = useToolsRouteNavigation();
	return <ToolsPage activeTab={{ kind: "builtin", tab }} {...nav} />;
}

function ToolsPluginRouteView({ plugin, tab }: { plugin: string; tab: string }) {
	const nav = useToolsRouteNavigation();
	return <ToolsPage activeTab={{ kind: "plugin", plugin, tab }} {...nav} />;
}

function TemplateEditorRouteView({ id }: { id: string }) {
	const router = useRouter();
	const navGuard = useUnsavedRouteGuard();
	return (
		<TemplateEditorPage
			id={id}
			leaveGuard={navGuard.guard}
			onBack={() => void router.navigate({ to: "/tools/$tab", params: { tab: "templates" } })}
			onOpenTemplate={({ id: nextId, replace }) =>
				void router.navigate({
					to: "/tools/templates/$id",
					params: { id: nextId },
					replace,
					ignoreBlocker: replace,
				})
			}
		/>
	);
}

/** `#/tools` · `#/tools/$tab` · `#/tools/templates/$id` · `#/tools/$plugin/$tab` 라우트를 만든다. */
export function createToolsRoutes<Parent extends AnyRoute>(parent: Parent) {
	const toolsIndex = createRoute({
		getParentRoute: () => parent,
		path: "tools",
		beforeLoad: () => {
			throw redirect({ to: "/tools/$tab", params: { tab: "keys" } });
		},
	});
	const tools = createRoute({
		getParentRoute: () => parent,
		path: "tools/$tab",
		beforeLoad: ({ params }) => {
			if (tabOf(TOOLS_TABS, params.tab) === undefined) throw redirect({ to: "/tools/$tab", params: { tab: "keys" } });
		},
		component: () => {
			const { tab } = tools.useParams() as { tab: BuiltinToolsTab };
			return <ToolsBuiltinRouteView tab={tab} />;
		},
	});
	const templateEditorRoute = createRoute({
		getParentRoute: () => parent,
		path: "tools/templates/$id",
		component: () => {
			const { id } = templateEditorRoute.useParams() as { id: string };
			return <TemplateEditorRouteView id={id} />;
		},
	});
	const toolsPluginTab = createRoute({
		getParentRoute: () => parent,
		path: "tools/$plugin/$tab",
		component: () => {
			const { plugin, tab } = toolsPluginTab.useParams() as { plugin: string; tab: string };
			return <ToolsPluginRouteView plugin={plugin} tab={tab} />;
		},
	});
	return [toolsIndex, tools, templateEditorRoute, toolsPluginTab] as const;
}
