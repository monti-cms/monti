import { type AnyRoute, createRoute, redirect, useParams, useRouter } from "@tanstack/react-router";
import {
	type BuiltinSettingsTab,
	type CollectionsLocation,
	type NavigateCollections,
	type SettingsActiveTab,
	SettingsPage,
} from "../pages/settings/index.ts";
import { collectionsSearch, SETTINGS_TABS, tabOf } from "./search.ts";
import { useUnsavedRouteGuard } from "./unsaved-route-guard.tsx";

// `#/settings/*` 라우트 묶음: `SettingsPage`를 라우터 이동 · 미저장 이탈 보호에 연결한다.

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

function SettingsBuiltinRouteView({ tab }: { tab: BuiltinSettingsTab }) {
	const nav = useSettingsRouteNavigation();
	const navGuard = useUnsavedRouteGuard();
	return <SettingsPage activeTab={{ kind: "builtin", tab }} {...nav} leaveGuard={navGuard.guard} />;
}

const COLLECTIONS_TAB: SettingsActiveTab = { kind: "builtin", tab: "collections" };

function SettingsCollectionsRouteView({ location }: { location: CollectionsLocation }) {
	const nav = useSettingsRouteNavigation();
	const navGuard = useUnsavedRouteGuard(
		(current, next) =>
			next.pathname !== current.pathname ||
			(["view", "field", "new", "in"] as const).some((name) => next.search[name] !== current.search[name]),
	);
	return (
		<SettingsPage activeTab={COLLECTIONS_TAB} {...nav} collectionsLocation={location} leaveGuard={navGuard.guard} />
	);
}

function SettingsPluginRouteView({ plugin, tab }: { plugin: string; tab: string }) {
	const nav = useSettingsRouteNavigation();
	return <SettingsPage activeTab={{ kind: "plugin", plugin, tab }} {...nav} />;
}

/** `#/settings` · `#/settings/$tab` · `#/settings/collections/$collection` · `#/settings/$plugin/$tab` 라우트를 만든다. 3단 이상 추가 세그먼트는 루트 안내 화면으로 보낸다. */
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
	// 컬렉션을 바꿔도 화면이 다시 서지 않게, 화면은 부모 라우트 하나가 그리고 자식은 주소만 나눈다.
	const settingsCollections = createRoute({
		getParentRoute: () => parent,
		path: "settings/collections",
		validateSearch: collectionsSearch,
		component: () => {
			const { collection } = useParams({ strict: false }) as { collection?: string };
			const search = settingsCollections.useSearch() as Omit<CollectionsLocation, "collection">;
			return <SettingsCollectionsRouteView location={{ ...search, collection }} />;
		},
	});
	const settingsCollectionsIndex = createRoute({ getParentRoute: () => settingsCollections, path: "/" });
	const settingsCollection = createRoute({ getParentRoute: () => settingsCollections, path: "$collection" });
	const settingsPluginTab = createRoute({
		getParentRoute: () => parent,
		path: "settings/$plugin/$tab",
		component: () => {
			const { plugin, tab } = settingsPluginTab.useParams() as { plugin: string; tab: string };
			return <SettingsPluginRouteView plugin={plugin} tab={tab} />;
		},
	});
	return [
		settingsIndex,
		settings,
		settingsCollections.addChildren([settingsCollectionsIndex, settingsCollection]),
		settingsPluginTab,
	] as const;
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
