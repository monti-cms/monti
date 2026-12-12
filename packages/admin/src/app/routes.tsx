import {
	createHashHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
	useLocation,
	useNavigate,
	useSearch,
} from "@tanstack/react-router";
import { useMessages } from "../i18n/i18n.tsx";
import { PlaceholderView } from "../screens/placeholder/view.tsx";
import { SignInView } from "../screens/sign-in/view.tsx";
import { usePref } from "../settings/prefs.ts";
import { useAiDock } from "./ai-context.tsx";
import { AiDock, AiLauncher } from "./ai-dock.tsx";
import { collectionRows, useFixtures } from "./demo.tsx";
import { EntryEditorRoute } from "./editor-route.tsx";
import { AdminFrameView, type Place } from "./frame-view.tsx";
import { CollectionListRoute } from "./list-route.tsx";
import { entrySearch, listSearch, mediaSearch, settingsTab } from "./search.ts";

// 해시 주소의 화면들. 바깥 틀은 언제나 [왼쪽 작업 칸] + [오른쪽 Monti AI 칸(열렸을 때)]이다.
// 목록 · 미디어 · 설정 · API 키 · 휴지통은 작업 칸 안에서 사이드바 틀(frame)에 서고, 글 편집은 틀 없이 작업 칸을 다 쓴다.
// Monti AI 칸은 뿌리에 서므로 화면을 오가도 대화가 그대로 남는다. 로그인 화면에서는 서지 않는다.

/** 뿌리: 왼쪽 작업 칸과 오른쪽 Monti AI 칸. */
function RootLayout() {
	const { pathname } = useLocation();
	const ai = useAiDock();
	return (
		<div className="flex h-screen bg-surface-0 font-sans text-ink">
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden">
				<Outlet />
			</div>
			{ai.open && pathname !== "/sign-in" ? (
				<div className="h-full flex-none py-3 pe-3">
					<AiDock />
				</div>
			) : null}
		</div>
	);
}

function placeOf(pathname: string, folder: string | undefined): Place | undefined {
	const [first, second] = pathname.split("/").filter(Boolean);
	if (first === "c" && second !== undefined) {
		const collection = decodeURIComponent(second);
		return folder === undefined || folder === "root"
			? { kind: "collection", collection }
			: { kind: "collection", collection, folder };
	}
	if (first === "media" || first === "trash" || first === "settings") return { kind: first };
	if (first === "tools") return { kind: "keys" };
	return undefined;
}

/** 틀의 데모 컨테이너: fixture에서 사이드바를 채우고, 개인 설정에서 화면 모드를 읽는다. */
function FrameRoute() {
	const fixtures = useFixtures();
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const { folder } = useSearch({ strict: false });
	const [screenMode, setScreenMode] = usePref("screenMode");
	const go = (place: Place) => {
		if (place.kind === "collection")
			navigate({
				to: "/c/$collection",
				params: { collection: place.collection },
				search: place.folder === undefined ? {} : { folder: place.folder },
			});
		else if (place.kind === "settings") navigate({ to: "/settings/$tab", params: { tab: "site" } });
		else if (place.kind === "keys") navigate({ to: "/tools/keys" });
		else navigate({ to: place.kind === "media" ? "/media" : "/trash" });
	};
	return (
		<AdminFrameView
			siteName={fixtures.siteName}
			collections={collectionRows(fixtures)}
			mediaCount={fixtures.media.length}
			trashCount={fixtures.trash.length}
			place={placeOf(pathname, typeof folder === "string" ? folder : undefined)}
			onNavigate={go}
			screenMode={screenMode}
			onScreenModeChange={setScreenMode}
		>
			<Outlet />
		</AdminFrameView>
	);
}

/** 다음 단계(D2)에서 그릴 화면의 자리. */
function Placeholder({ title }: { title: string }) {
	return <PlaceholderView title={title} note={useMessages().placeholder} headerEnd={<AiLauncher />} />;
}

const root = createRootRoute({ component: RootLayout });

/** 로그인은 화면 상태 하나다(`#/sign-in`). 틀 밖에 서고, Monti AI 칸도 서지 않는다. */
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
	component: CollectionListRoute,
});

/** 글 편집: 틀(사이드바) 밖, 작업 칸을 다 쓴다. 뿌리의 Monti AI 칸은 함께 쓴다. */
const entry = createRoute({
	getParentRoute: () => root,
	path: "c/$collection/$id",
	validateSearch: entrySearch,
	component: EntryEditorRoute,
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
	entry,
	frame.addChildren([home, collection, media, trash, settings, keys]),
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
