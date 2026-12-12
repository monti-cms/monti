import {
	createHashHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
	useLocation,
	useParams,
} from "@tanstack/react-router";
import { useState } from "react";
import { useMessages } from "../i18n/i18n.tsx";
import { PlaceholderView } from "../screens/placeholder/view.tsx";
import { usePref } from "../settings/prefs.ts";
import { collectionRows, useFixtures } from "./demo.tsx";
import { AdminFrameView, type Place } from "./frame-view.tsx";
import { entrySearch, listSearch, mediaSearch, settingsTab } from "./search.ts";

// 해시 주소의 화면들(plan §3.5). 화면이 아직 없는 곳은 자리(PlaceholderView)만 있다.

function placeOf(pathname: string, folder?: string): Place | undefined {
	const [first, second] = pathname.split("/").filter(Boolean);
	if (first === "c" && second !== undefined) {
		return { kind: "collection", collection: decodeURIComponent(second), folder };
	}
	if (first === "media" || first === "trash" || first === "settings") return { kind: first };
	if (first === "tools") return { kind: "tools" };
	return undefined;
}

/** 틀의 데모 컨테이너: fixture에서 사이드바를 채우고, 개인 설정에서 화면 모드를 읽는다. */
function FrameRoute() {
	const fixtures = useFixtures();
	const { pathname, search } = useLocation();
	const folder = (search as { folder?: string }).folder;
	const [screenMode, setScreenMode] = usePref("screenMode");
	const [rail, setRail] = useState(false);
	return (
		<AdminFrameView
			siteName={fixtures.siteName}
			collections={collectionRows(fixtures)}
			trashCount={fixtures.trash.length}
			place={placeOf(pathname, folder)}
			mediaCount={fixtures.media.length}
			bare={pathname.split("/").filter(Boolean).length === 3}
			rail={rail}
			onRailChange={setRail}
			screenMode={screenMode}
			onScreenModeChange={setScreenMode}
		>
			<Outlet />
		</AdminFrameView>
	);
}

function Placeholder({ title }: { title: string }) {
	return <PlaceholderView title={title} note={useMessages().placeholder} />;
}

const root = createRootRoute({ component: Outlet });

/** 로그인은 화면 상태 하나다(`#/sign-in`). 틀 밖에 선다. */
const signIn = createRoute({
	getParentRoute: () => root,
	path: "sign-in",
	component: () => <Placeholder title={useFixtures().siteName} />,
});

const frame = createRoute({ getParentRoute: () => root, id: "frame", component: FrameRoute });

const home = createRoute({
	getParentRoute: () => frame,
	path: "/",
	beforeLoad: () => {
		throw redirect({ to: "/c/$collection", params: { collection: "posts" } });
	},
});

const collection = createRoute({
	getParentRoute: () => frame,
	path: "c/$collection",
	validateSearch: listSearch,
	component: function CollectionRoute() {
		const { collection: name } = useParams({ from: "/frame/c/$collection" });
		const label = useFixtures().schema.collections[name]?.label ?? name;
		return <Placeholder title={label} />;
	},
});

const entry = createRoute({
	getParentRoute: () => frame,
	path: "c/$collection/$id",
	validateSearch: entrySearch,
	component: () => <Placeholder title={useMessages().pages.entry} />,
});

const media = createRoute({
	getParentRoute: () => frame,
	path: "media",
	validateSearch: mediaSearch,
	component: () => <Placeholder title={useMessages().pages.media} />,
});

const trash = createRoute({
	getParentRoute: () => frame,
	path: "trash",
	component: () => <Placeholder title={useMessages().pages.trash} />,
});

const settings = createRoute({
	getParentRoute: () => frame,
	path: "settings/$tab",
	beforeLoad: ({ params }) => {
		if (settingsTab(params.tab) === undefined) throw redirect({ to: "/settings/$tab", params: { tab: "site" } });
	},
	component: () => <Placeholder title={useMessages().pages.settings} />,
});

const keys = createRoute({
	getParentRoute: () => frame,
	path: "tools/keys",
	component: () => <Placeholder title={useMessages().pages.keys} />,
});

const routeTree = root.addChildren([
	signIn,
	frame.addChildren([home, collection, entry, media, trash, settings, keys]),
]);

/** 해시 주소(`#/c/posts`)로 움직이는 라우터: 관리자가 놓인 페이지의 경로는 그대로다. */
export function createAdminRouter() {
	return createRouter({ routeTree, history: createHashHistory() });
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof createAdminRouter>;
	}
}
