import { useQuery } from "@tanstack/react-query";
import {
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	type RouterHistory,
	redirect,
	useLocation,
	useRouter,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { schemaQueries } from "../entities/schema/api/queries.ts";
import { EditorPage, EntrySideEditor } from "../pages/editor/index.ts";
import { ListPage, type ListSearch } from "../pages/list/index.ts";
import { MediaPage } from "../pages/media/index.ts";
import { SignInPage } from "../pages/sign-in/index.ts";
import { TrashPage } from "../pages/trash/index.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
import { AdminFrame } from "./admin-frame.tsx";
import { createAdminHashHistory } from "./admin-hash-history.ts";
import { PagePlaceholder } from "./page-placeholders.tsx";
import { PluginNotFoundView, PluginPageView } from "./plugin-page-route.tsx";
import { entrySearch, listSearch, mediaSearch, SETTINGS_TABS, signInSearch, TOOLS_TABS, tabOf } from "./search.ts";
import { useUnsavedRouteGuard } from "./unsaved-route-guard.tsx";

// 해시 주소의 화면들. 각 화면은 `docs/acceptance/admin/` 승인 후 `src/pages/<name>/`에서 새로 구현해 연결한다.

function RootLayout() {
	return (
		<div className="flex h-screen font-sans text-ink">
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

function RootNotFound() {
	return (
		<AdminFrame>
			<PluginNotFoundView />
		</AdminFrame>
	);
}

const root = createRootRoute({ component: RootLayout, notFoundComponent: RootNotFound });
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

/** 목록에서 연 글은 돌아갈 목록 조건을 주소가 아니라 기록(history state)에 갖고 다닌다. 주소를 나눠도 남의 필터가 따라가지 않는다. */
interface EditorOrigin {
	listSearch?: ListSearch;
}

function CollectionListRoute() {
	const { collection } = collectionRoute.useParams();
	const search = collectionRoute.useSearch();
	const { entry: openEntry, ...listConditions } = search;
	const origin = { listSearch: listConditions };
	const navigate = collectionRoute.useNavigate();
	const client = useAdminClient();
	const schema = useQuery(schemaQueries.get(client));
	const collectionSchema = schema.data?.collections[collection];
	const isFieldOnly = collectionSchema !== undefined && !collectionSchema.body;
	const navGuard = useUnsavedRouteGuard(
		(current, next) =>
			next.pathname !== current.pathname ||
			next.search.entry !== current.search.entry ||
			next.search.locale !== current.search.locale ||
			(current.search.entry === "new" && next.search.folder !== current.search.folder),
	);

	return (
		<ListPage
			collection={collection}
			{...listConditions}
			sidePanel={
				isFieldOnly && openEntry ? (
					<EntrySideEditor
						collection={collection}
						id={openEntry}
						locale={search.locale}
						folder={search.folder}
						leaveGuard={navGuard.guard}
						onClose={() => navigate({ search: listConditions })}
						onOpenEntry={({ id: nextId, locale: nextLocale, replace }) =>
							navigate({
								search: { ...search, entry: nextId, locale: nextLocale ?? search.locale },
								replace,
								// `replace`는 새 글의 첫 저장과 번역 언어를 지운 뒤에만 쓴다. 이어지는 같은 세션이나 이미 버린 세션의 주소 교체라 묻지 않는다.
								ignoreBlocker: replace,
							})
						}
					/>
				) : undefined
			}
			onSearchChange={(next, options) =>
				navigate({
					search: { ...next, entry: openEntry },
					replace: options?.replace,
				})
			}
			onOpenEntry={({ id, locale }) =>
				isFieldOnly
					? navigate({ search: { ...search, entry: id, locale } })
					: navigate({ to: "/c/$collection/$id", params: { collection, id }, search: { locale }, state: origin })
			}
			onCreateEntry={({ locale, folderId, templateId }) =>
				isFieldOnly
					? navigate({ search: { ...search, folder: folderId ?? search.folder, entry: "new", locale } })
					: navigate({
							to: "/c/$collection/$id",
							params: { collection, id: "new" },
							search: { locale, folder: folderId ?? undefined, template: templateId },
							state: origin,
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
	const client = useAdminClient();
	const schema = useQuery(schemaQueries.get(client));
	const collectionSchema = schema.data?.collections[collection];
	const isFieldOnly = collectionSchema !== undefined && !collectionSchema.body;
	const navGuard = useUnsavedRouteGuard();
	const listSearch = useLocation({ select: ({ state }) => state.listSearch });

	useEffect(() => {
		if (!isFieldOnly) return;
		// 본문 없는 컬렉션은 목록의 옆 패널로 돌려보낸다. 편집기를 아직 열지 않았으므로 묻지 않는다.
		void navigate({
			to: "/c/$collection",
			params: { collection },
			search: { entry: id, locale: search.locale, folder: search.folder },
			replace: true,
			ignoreBlocker: true,
		});
	}, [collection, id, isFieldOnly, navigate, search.folder, search.locale]);

	if (schema.isPending || isFieldOnly) return null;

	return (
		<EditorPage
			collection={collection}
			id={id}
			locale={search.locale}
			template={search.template}
			folder={search.folder}
			leaveGuard={navGuard.guard}
			onBack={() =>
				navigate({
					to: "/c/$collection",
					params: { collection },
					// 떠나온 목록의 조건 그대로 돌아간다. 주소로 바로 열었으면 돌아갈 조건이 없어 보던 언어만 잇는다.
					search: listSearch ?? { locale: search.locale },
				})
			}
			onOpenEntry={({ id: nextId, locale: nextLocale, replace }) =>
				navigate({
					to: "/c/$collection/$id",
					params: { collection, id: nextId },
					search: { locale: nextLocale },
					state: { listSearch },
					replace,
					// `replace`는 새 글의 첫 저장과 번역 언어를 지운 뒤에만 쓴다. 이어지는 같은 세션이나 이미 버린 세션의 주소 교체라 묻지 않는다.
					ignoreBlocker: replace,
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
	return (
		<MediaPage
			folder={search.folder}
			file={search.file}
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
	component: TrashPage,
});

const agent = createRoute({
	getParentRoute: () => frame,
	path: "agent",
	component: () => <PagePlaceholder title="에이전트" />,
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

function PluginPageRoute() {
	const { plugin, page } = pluginPageRoute.useParams();
	return <PluginPageView plugin={plugin} page={page} />;
}

const pluginPageRoute = createRoute({
	getParentRoute: () => frame,
	path: "p/$plugin/$page",
	component: PluginPageRoute,
	errorComponent: PluginNotFoundView,
});

const pluginFallbackRoute = createRoute({
	getParentRoute: () => frame,
	path: "p/$",
	component: PluginNotFoundView,
});

function SignInRoute() {
	const search = signIn.useSearch();
	const router = useRouter();
	return <SignInPage next={search.next} onSignedIn={(to, options) => void router.navigate({ href: to, ...options })} />;
}

const signIn = createRoute({
	getParentRoute: () => root,
	path: "sign-in",
	validateSearch: signInSearch,
	component: SignInRoute,
});

const routeTree = root.addChildren([
	signIn,
	frame.addChildren([
		home,
		collectionsIndex,
		collectionRoute,
		entry,
		media,
		agent,
		trash,
		settingsIndex,
		settings,
		toolsIndex,
		tools,
		pluginPageRoute,
		pluginFallbackRoute,
	]),
]);

/** 해시 주소(`#/c/posts`)로 움직이는 라우터: 관리자가 놓인 페이지의 경로는 그대로다. */
export function createAdminRouter(history?: RouterHistory) {
	return createRouter({ routeTree, history: history ?? createAdminHashHistory() });
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof createAdminRouter>;
	}
	interface HistoryState extends EditorOrigin {}
}
