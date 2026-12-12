import {
	createHashHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
	useLocation,
} from "@tanstack/react-router";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import { AiDock, AiPet } from "../screens/ai-dock.tsx";
import { EditorScreen } from "../screens/editor.tsx";
import { ListScreen } from "../screens/list.tsx";
import { MediaScreen } from "../screens/media.tsx";
import { SettingsScreen } from "../screens/settings.tsx";
import { SignInScreen } from "../screens/sign-in.tsx";
import { ToolsScreen } from "../screens/tools.tsx";
import { TrashScreen } from "../screens/trash.tsx";
import { entrySearch, listSearch, mediaSearch, SETTINGS_TABS, TOOLS_TABS, tabOf } from "./search.ts";

// 해시 주소의 화면들. 바깥 틀은 언제나 [왼쪽 작업 칸] + [오른쪽 Monti AI 칸(열렸을 때)]이다.
// 목록 · 미디어 · 도구 · 휴지통 · 설정은 작업 칸 안에서 사이드바 틀에 서고, 글 편집은 틀 없이 작업 칸을 다 쓴다.
// Monti AI 칸은 뿌리에 서므로 화면을 오가도 대화가 그대로 남는다. 로그인 화면에서는 서지 않는다.

function RootLayout() {
	const { pathname } = useLocation();
	const ai = useAiDock();
	const signedOut = pathname === "/sign-in";
	return (
		<div className="flex h-screen bg-surface-0 font-sans text-ink">
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden">
				<Outlet />
			</div>
			{ai.open && !signedOut ? <AiDock /> : null}
			{signedOut ? null : <AiPet />}
		</div>
	);
}

const root = createRootRoute({ component: RootLayout });

/** 사이드바 틀의 화면들을 묶는 자리(틀은 화면마다 `AdminFrame`이 그린다). */
const frame = createRoute({ getParentRoute: () => root, id: "frame", component: Outlet });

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
	component: ListScreen,
});

/** 글 편집: 틀(사이드바) 밖, 작업 칸을 다 쓴다. */
const entry = createRoute({
	getParentRoute: () => root,
	path: "c/$collection/$id",
	validateSearch: entrySearch,
	component: EditorScreen,
});

const media = createRoute({
	getParentRoute: () => frame,
	path: "media",
	validateSearch: mediaSearch,
	component: MediaScreen,
});

const trash = createRoute({ getParentRoute: () => frame, path: "trash", component: TrashScreen });

const settings = createRoute({
	getParentRoute: () => frame,
	path: "settings/$tab",
	beforeLoad: ({ params }) => {
		if (tabOf(SETTINGS_TABS, params.tab) === undefined)
			throw redirect({ to: "/settings/$tab", params: { tab: "site" } });
	},
	component: SettingsScreen,
});

const tools = createRoute({
	getParentRoute: () => frame,
	path: "tools/$tab",
	beforeLoad: ({ params }) => {
		if (tabOf(TOOLS_TABS, params.tab) === undefined) throw redirect({ to: "/tools/$tab", params: { tab: "keys" } });
	},
	component: ToolsScreen,
});

/** 로그인은 틀 밖에 서고, Monti AI 칸도 서지 않는다. */
const signIn = createRoute({ getParentRoute: () => root, path: "sign-in", component: SignInScreen });

const routeTree = root.addChildren([
	signIn,
	entry,
	frame.addChildren([home, collection, media, trash, settings, tools]),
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
