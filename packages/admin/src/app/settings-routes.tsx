import { type AnyRoute, createRoute, redirect, useMatches, useRouter } from "@tanstack/react-router";
import {
	type BuiltinSettingsTab,
	type CollectionsLocation,
	type NavigateCollections,
	type SettingsActiveTab,
	SettingsPage,
} from "../pages/settings/index.ts";
import { collectionsSearch, SETTINGS_TABS, tabOf } from "./search.ts";
import { useUnsavedRouteGuard } from "./unsaved-route-guard.tsx";

// `/settings/*` 라우트 묶음: `SettingsPage`를 라우터 이동 · 미저장 이탈 보호에 연결한다.

function useSettingsRouteNavigation() {
	const router = useRouter();
	return {
		onSelectTab: (next: SettingsActiveTab) => {
			if (next.kind === "plugin") {
				void router.navigate({ to: "/settings/$plugin/$tab", params: { plugin: next.plugin, tab: next.tab } });
			} else if (next.tab === "collections") {
				void router.navigate({ to: "/settings/collections" });
			} else {
				void router.navigate({ to: "/settings/$tab", params: { tab: next.tab } });
			}
		},
		onNavigateCollections: (({ collection, ...search }, { replace, force } = {}) => {
			const options = { search, replace, ignoreBlocker: force };
			if (collection === undefined) void router.navigate({ to: "/settings/collections", ...options });
			else void router.navigate({ to: "/settings/collections/$collection", params: { collection }, ...options });
		}) satisfies NavigateCollections,
	};
}

const isSettings = (fullPath: string | undefined): boolean => fullPath?.startsWith("/settings") === true;

/** 주소가 가리키는 설정 탭. */
function activeTabOf(fullPath: string, params: Record<string, string | undefined>): SettingsActiveTab {
	const { plugin = "", tab = "" } = params;
	if (fullPath === "/settings/$plugin/$tab") return { kind: "plugin", plugin, tab };
	return { kind: "builtin", tab: fullPath === "/settings/$tab" ? (tab as BuiltinSettingsTab) : "collections" };
}

/** 설정의 모든 탭이 함께 쓰는 화면 하나. 탭을 옮겨도 다시 서지 않아 저장하지 않은 초안이 이어진다. */
function SettingsRouteView() {
	const nav = useSettingsRouteNavigation();
	const navGuard = useUnsavedRouteGuard(
		(current, next) =>
			next.pathname !== current.pathname ||
			(["view", "field", "new", "in", "preview"] as const).some((name) => next.search[name] !== current.search[name]),
		(current, next) => isSettings(current.fullPath) && isSettings(next.fullPath),
	);
	const { fullPath, params, search } = useMatches({
		select: (matches) => {
			const last = matches.at(-1);
			return { fullPath: last?.fullPath ?? "", params: last?.params ?? {}, search: last?.search ?? {} };
		},
	});
	const activeTab = activeTabOf(fullPath, params);
	const isCollections = activeTab.kind === "builtin" && activeTab.tab === "collections";
	const { collection } = params as { collection?: string };
	return (
		<SettingsPage
			activeTab={activeTab}
			{...nav}
			collectionsLocation={isCollections ? { ...(search as CollectionsLocation), collection } : undefined}
			leaveGuard={navGuard.guard}
		/>
	);
}

/** `/settings` · `/settings/$tab` · `/settings/collections/$collection` · `/settings/$plugin/$tab` 라우트를 만든다. 화면은 부모 라우트 하나가 그리고 자식은 주소만 나눈다. 3단 이상 추가 세그먼트는 루트 안내 화면으로 보낸다. */
export function createSettingsRoutes<Parent extends AnyRoute>(parent: Parent) {
	const settings = createRoute({ getParentRoute: () => parent, path: "settings", component: SettingsRouteView });
	const settingsIndex = createRoute({
		getParentRoute: () => settings,
		path: "/",
		beforeLoad: () => {
			throw redirect({ to: "/settings/$tab", params: { tab: "site" } });
		},
	});
	const settingsTab = createRoute({
		getParentRoute: () => settings,
		path: "$tab",
		beforeLoad: ({ params }) => {
			if (tabOf(SETTINGS_TABS, params.tab) === undefined) {
				throw redirect({ to: "/settings/$tab", params: { tab: "site" } });
			}
		},
	});
	const settingsCollections = createRoute({
		getParentRoute: () => settings,
		path: "collections",
		validateSearch: collectionsSearch,
	});
	const settingsCollectionsIndex = createRoute({ getParentRoute: () => settingsCollections, path: "/" });
	const settingsCollection = createRoute({ getParentRoute: () => settingsCollections, path: "$collection" });
	const settingsPluginTab = createRoute({ getParentRoute: () => settings, path: "$plugin/$tab" });
	return settings.addChildren([
		settingsIndex,
		settingsTab,
		settingsCollections.addChildren([settingsCollectionsIndex, settingsCollection]),
		settingsPluginTab,
	]);
}

const decodedOf = (segment: string): string => {
	try {
		return decodeURIComponent(segment);
	} catch {
		return segment;
	}
};

/**
 * 라우터는 주소를 풀고 대소문자를 가리지 않고 견주므로 `/settings/%63ollections/posts`도 컬렉션 라우트로 읽는다. 플러그인 이름
 * 자리에 적힌 `collections`는 등록될 수 없는 이름이라, 한 번 더 감싸 컬렉션 화면이 아니라 플러그인 탭으로 보낸다.
 */
export function keepReservedSettingsSegment(url: URL): URL {
	const [, root = "", segment = "", ...rest] = url.pathname.split("/");
	const isReserved = (name: string) => name.toLowerCase() === "collections";
	if (rest.length === 0 || decodedOf(root).toLowerCase() !== "settings") return url;
	if (isReserved(segment) || !isReserved(decodedOf(segment))) return url;
	url.pathname = ["", root, encodeURIComponent(segment), ...rest].join("/");
	return url;
}
