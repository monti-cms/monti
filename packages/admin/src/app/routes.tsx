import { EmptyState, PageHeader, PageShell } from "@monti-cms/ui";
import {
	createHashHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
	useLocation,
} from "@tanstack/react-router";
import { AdminFrame, useFrameControls } from "./admin-frame.tsx";
import { entrySearch, listSearch, mediaSearch, SETTINGS_TABS, TOOLS_TABS, tabOf } from "./search.ts";

// 해시 주소의 화면들. 각 화면은 `docs/acceptance/admin/` 승인 후 `src/pages/<name>/`에서 새로 구현해 연결한다.

function RootLayout() {
	return (
		<div className="flex h-screen bg-surface-0 font-sans text-ink">
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden">
				<Outlet />
			</div>
		</div>
	);
}

function FrameLayout() {
	return (
		<AdminFrame>
			<Outlet />
		</AdminFrame>
	);
}

function PagePlaceholder({ title }: { title: string }) {
	const { pathname } = useLocation();
	const frame = useFrameControls();
	return (
		<PageShell header={<PageHeader beforeTitle={frame.sidebarToggle} title={title} trailing={frame.aiLauncher} />}>
			<div className="flex flex-1 items-center justify-center py-20">
				<EmptyState title="준비 중" description={`${pathname} 화면은 AC 합의 후 차례로 구현합니다.`} />
			</div>
		</PageShell>
	);
}

function StandalonePlaceholder({ title }: { title: string }) {
	const { pathname } = useLocation();
	return (
		<div className="flex flex-1 items-center justify-center py-20">
			<EmptyState title={title} description={`${pathname} 화면은 AC 합의 후 차례로 구현합니다.`} />
		</div>
	);
}

const root = createRootRoute({ component: RootLayout });
const frame = createRoute({ getParentRoute: () => root, id: "frame", component: FrameLayout });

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
	component: () => <PagePlaceholder title="글 목록" />,
});

const entry = createRoute({
	getParentRoute: () => root,
	path: "c/$collection/$id",
	validateSearch: entrySearch,
	component: () => <StandalonePlaceholder title="글 편집기" />,
});

const media = createRoute({
	getParentRoute: () => frame,
	path: "media",
	validateSearch: mediaSearch,
	component: () => <PagePlaceholder title="미디어" />,
});

const trash = createRoute({
	getParentRoute: () => frame,
	path: "trash",
	component: () => <PagePlaceholder title="휴지통" />,
});

const settings = createRoute({
	getParentRoute: () => frame,
	path: "settings/$tab",
	beforeLoad: ({ params }) => {
		if (tabOf(SETTINGS_TABS, params.tab) === undefined)
			throw redirect({ to: "/settings/$tab", params: { tab: "site" } });
	},
	component: () => <PagePlaceholder title="설정" />,
});

const tools = createRoute({
	getParentRoute: () => frame,
	path: "tools/$tab",
	beforeLoad: ({ params }) => {
		if (tabOf(TOOLS_TABS, params.tab) === undefined) throw redirect({ to: "/tools/$tab", params: { tab: "keys" } });
	},
	component: () => <PagePlaceholder title="도구" />,
});

const signIn = createRoute({
	getParentRoute: () => root,
	path: "sign-in",
	component: () => <StandalonePlaceholder title="로그인" />,
});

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
