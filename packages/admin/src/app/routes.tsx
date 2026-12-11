import {
	createHashHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
	useLocation,
	useNavigate,
	useParams,
	useSearch,
} from "@tanstack/react-router";
import { useState } from "react";
import { useMessages } from "../i18n/i18n.tsx";
import { PlaceholderView } from "../screens/placeholder/view.tsx";
import { SignInView } from "../screens/sign-in/view.tsx";
import { usePref } from "../settings/prefs.ts";
import { collectionRows, useFixtures } from "./demo.tsx";
import { AdminFrameView, type Place } from "./frame-view.tsx";
import { ListDemo } from "./list-demo.tsx";
import { entrySearch, listSearch, mediaSearch, settingsTab } from "./search.ts";

// 해시 주소의 화면들(plan §3.5). 화면이 아직 없는 곳은 자리(PlaceholderView)만 있다.

function placeOf(pathname: string, folder: unknown): Place | undefined {
	const [first, second, third] = pathname.split("/").filter(Boolean);
	if (first === "c" && second !== undefined)
		return {
			kind: "collection",
			collection: decodeURIComponent(second),
			folder: third === undefined && typeof folder === "string" ? folder : undefined,
		};
	if (first === "media" || first === "trash" || first === "settings") return { kind: first };
	if (first === "tools") return { kind: "tools" };
	return undefined;
}

/** 틀의 데모 컨테이너: fixture에서 사이드바를 채우고, 개인 설정에서 화면 모드를 읽는다. */
function FrameRoute() {
	const fixtures = useFixtures();
	const { pathname, search } = useLocation();
	const place = placeOf(pathname, (search as { folder?: unknown }).folder);
	const [screenMode, setScreenMode] = usePref("screenMode");
	const [rail, setRail] = useState(false);
	return (
		<AdminFrameView
			siteName={fixtures.siteName}
			collections={collectionRows(fixtures, place?.kind === "collection" ? place.collection : undefined)}
			trashCount={fixtures.trash.length}
			place={place}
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
	component: function SignInRoute() {
		return <SignInView siteName={useFixtures().siteName} />;
	},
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
		const search = useSearch({ from: "/frame/c/$collection" });
		const navigate = useNavigate();
		const known = useFixtures().schema.collections[name] !== undefined;
		if (!known) return <Placeholder title={name} />;
		const base = `#/c/${encodeURIComponent(name)}`;
		return (
			<ListDemo
				key={name}
				collection={name}
				state={search}
				onState={(next) =>
					navigate({ to: "/c/$collection", params: { collection: name }, search: next, replace: true })
				}
				entryHref={(id) => `${base}/${encodeURIComponent(id)}`}
				folderHref={(id) => (id === null ? base : `${base}?folder=${encodeURIComponent(id)}`)}
				onNew={() => navigate({ to: "/c/$collection/$id", params: { collection: name, id: "new" } })}
			/>
		);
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
