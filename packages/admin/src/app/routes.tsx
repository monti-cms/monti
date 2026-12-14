import { EmptyState, MontiActor, PageHeader, PageShell } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import {
	createBrowserHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { schemaQueries } from "../entities/schema/api/queries.ts";
import { EditorPage, EntrySideEditor } from "../pages/editor/index.ts";
import { ListPage } from "../pages/list/index.ts";
import { MediaPage } from "../pages/media/index.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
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
	const frame = useFrameControls();
	return (
		<PageShell bottomBar={frame.aiLauncher} header={<PageHeader beforeTitle={frame.sidebarToggle} title={title} />}>
			<div className="flex flex-1 items-center justify-center py-20">
				<EmptyState
					illustration={<MontiActor pose="melted" size="xl" />}
					ground={false}
					title="준비 중"
					description="곧 만나볼 수 있어요."
				/>
			</div>
		</PageShell>
	);
}

function StandalonePlaceholder({ title }: { title: string }) {
	return (
		<div className="flex flex-1 items-center justify-center py-20">
			<EmptyState
				illustration={<MontiActor pose="melted" size="xl" />}
				ground={false}
				title={title}
				description="곧 만나볼 수 있어요."
			/>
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

const collectionsIndex = createRoute({
	getParentRoute: () => frame,
	path: "c",
	beforeLoad: () => {
		throw redirect({ to: "/c/$collection", params: { collection: "posts" } });
	},
});

function CollectionListRoute() {
	const { collection } = collectionRoute.useParams();
	const search = collectionRoute.useSearch();
	const navigate = collectionRoute.useNavigate();
	const frame = useFrameControls();
	const client = useAdminClient();
	const schema = useQuery(schemaQueries.get(client));
	const collectionSchema = schema.data?.collections[collection];
	const isFieldOnly = collectionSchema !== undefined && !collectionSchema.body;

	return (
		<ListPage
			collection={collection}
			folder={search.folder}
			q={search.q}
			page={search.page}
			locale={search.locale}
			sidebarToggle={frame.sidebarToggle}
			aiLauncher={frame.aiLauncher}
			sidePanel={
				isFieldOnly && search.entry ? (
					<EntrySideEditor
						collection={collection}
						id={search.entry}
						locale={search.locale}
						folder={search.folder}
						onClose={() =>
							navigate({ search: { folder: search.folder, q: search.q, page: search.page, locale: search.locale } })
						}
						onOpenEntry={({ id: nextId, locale: nextLocale, replace }) =>
							navigate({
								search: {
									folder: search.folder,
									q: search.q,
									page: search.page,
									entry: nextId,
									locale: nextLocale ?? search.locale,
								},
								replace,
							})
						}
					/>
				) : undefined
			}
			onSearchChange={(next) =>
				navigate({
					search: { ...next, entry: search.entry },
				})
			}
			onOpenEntry={({ id, locale }) =>
				isFieldOnly
					? navigate({ search: { folder: search.folder, q: search.q, page: search.page, entry: id, locale } })
					: navigate({ to: "/c/$collection/$id", params: { collection, id }, search: { locale } })
			}
			onCreateEntry={({ locale, folderId, templateId }) =>
				isFieldOnly
					? navigate({
							search: { folder: folderId ?? search.folder, q: search.q, page: search.page, entry: "new", locale },
						})
					: navigate({
							to: "/c/$collection/$id",
							params: { collection, id: "new" },
							search: { locale, folder: folderId ?? undefined, template: templateId },
						})
			}
		/>
	);
}

const collectionRoute = createRoute({
	getParentRoute: () => frame,
	path: "c/$collection",
	validateSearch: listSearch,
	component: CollectionListRoute,
});

function EntryEditorRoute() {
	const { collection, id } = entry.useParams();
	const search = entry.useSearch();
	const navigate = entry.useNavigate();
	const frame = useFrameControls();
	const client = useAdminClient();
	const schema = useQuery(schemaQueries.get(client));
	const collectionSchema = schema.data?.collections[collection];
	const isFieldOnly = collectionSchema !== undefined && !collectionSchema.body;

	useEffect(() => {
		if (!isFieldOnly) return;
		void navigate({
			to: "/c/$collection",
			params: { collection },
			search: { entry: id, locale: search.locale, folder: search.folder },
			replace: true,
		});
	}, [collection, id, isFieldOnly, navigate, search.folder, search.locale]);

	if (isFieldOnly) return null;

	return (
		<EditorPage
			collection={collection}
			id={id}
			locale={search.locale}
			template={search.template}
			folder={search.folder}
			sidebarToggle={frame.sidebarToggle}
			aiLauncher={frame.aiLauncher}
			onBack={() => navigate({ to: "/c/$collection", params: { collection }, search: { locale: search.locale } })}
			onOpenEntry={({ id: nextId, locale: nextLocale, replace }) =>
				navigate({
					to: "/c/$collection/$id",
					params: { collection, id: nextId },
					search: { locale: nextLocale },
					replace,
				})
			}
		/>
	);
}

const entry = createRoute({
	getParentRoute: () => frame,
	path: "c/$collection/$id",
	validateSearch: entrySearch,
	component: EntryEditorRoute,
});

function MediaLibraryRoute() {
	const search = media.useSearch();
	const navigate = media.useNavigate();
	const frame = useFrameControls();
	return (
		<MediaPage
			folder={search.folder}
			file={search.file}
			sidebarToggle={frame.sidebarToggle}
			aiLauncher={frame.aiLauncher}
			onSearchChange={(next, options) => navigate({ search: next, replace: options?.replace })}
			onOpenEntry={({ collection, id, locale }) =>
				navigate({ to: "/c/$collection/$id", params: { collection, id }, search: { locale } })
			}
		/>
	);
}

const media = createRoute({
	getParentRoute: () => frame,
	path: "media",
	validateSearch: mediaSearch,
	component: MediaLibraryRoute,
});

const trash = createRoute({
	getParentRoute: () => frame,
	path: "trash",
	component: () => <PagePlaceholder title="휴지통" />,
});

const settingsIndex = createRoute({
	getParentRoute: () => frame,
	path: "settings",
	beforeLoad: () => {
		throw redirect({ to: "/settings/$tab", params: { tab: "site" } });
	},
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

const toolsIndex = createRoute({
	getParentRoute: () => frame,
	path: "tools",
	beforeLoad: () => {
		throw redirect({ to: "/tools/$tab", params: { tab: "keys" } });
	},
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
	frame.addChildren([
		home,
		collectionsIndex,
		collectionRoute,
		entry,
		media,
		trash,
		settingsIndex,
		settings,
		toolsIndex,
		tools,
	]),
]);

/**
 * 호스트 페이지 쿼리(`?scenario=extreme`)와 해시 내부 쿼리(`#/c/posts?page=2`)가 충돌하지 않는 해시 히스토리.
 * 기본 `createHashHistory`는 해시 뒤에 호스트 `location.search`를 이어 붙여 `?page=2?scenario=extreme`로 깨뜨린다.
 */
function createAdminHashHistory() {
	return createBrowserHistory({
		parseLocation: () => {
			const raw = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "/";
			const href = raw.startsWith("/") ? raw : `/${raw}`;
			const queryIndex = href.indexOf("?");
			const pathname = queryIndex === -1 ? href : href.slice(0, queryIndex) || "/";
			const search = queryIndex === -1 ? "" : href.slice(queryIndex);
			const state = (window.history.state ?? { __TSR_index: 0, key: "init", __TSR_key: "init" }) as {
				__TSR_index: number;
				key?: string;
				__TSR_key?: string;
			};
			return { href, pathname, search, hash: "", state };
		},
		createHref: (href) => `${window.location.pathname}${window.location.search}#${href}`,
	});
}

/** 해시 주소(`#/c/posts`)로 움직이는 라우터: 관리자가 놓인 페이지의 경로는 그대로다. */
export function createAdminRouter() {
	return createRouter({ routeTree, history: createAdminHashHistory() });
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof createAdminRouter>;
	}
}
