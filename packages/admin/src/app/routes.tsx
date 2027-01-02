import { useQuery } from "@tanstack/react-query";
import {
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	type RouterHistory,
	useLocation,
	useRouter,
} from "@tanstack/react-router";
import { useContext, useEffect } from "react";
import { schemaQueries } from "../entities/schema/api/queries.ts";
import { EditorPage, EntrySideEditor } from "../pages/editor/index.ts";
import { ListPage, type ListSearch } from "../pages/list/index.ts";
import { MediaPage } from "../pages/media/index.ts";
import { SignInPage } from "../pages/sign-in/index.ts";
import { TrashPage } from "../pages/trash/index.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
import { AdminAddressContext } from "../shared/lib/admin-address.ts";
import { AdminFrame } from "./admin-frame.tsx";
import { useEntryPreview } from "./entry-preview.ts";
import { FirstCollectionRedirect } from "./first-collection-redirect.tsx";
import { PluginNotFoundView, PluginPageView } from "./plugin-page-route.tsx";
import { entrySearch, listSearch, mediaSearch, parseAdminSearch, signInSearch } from "./search.ts";
import { createSettingsRoutes, keepReservedSettingsSegment } from "./settings-routes.tsx";
import { createToolsRoutes } from "./tools-routes.tsx";
import { useUnsavedRouteGuard } from "./unsaved-route-guard.tsx";

// 관리자의 화면들. 경로는 모두 관리자가 놓인 곳을 뺀 라우터 안의 것이다. 각 화면은 `docs/acceptance/admin/` 승인 후 `src/pages/<name>/`에서 새로 구현해 연결한다.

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
	component: FirstCollectionRedirect,
});

const collectionsIndex = createRoute({
	getParentRoute: () => frame,
	path: "c",
	component: FirstCollectionRedirect,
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
			sidePanel={(captureOwnSave, capturePublicationDeselect) =>
				isFieldOnly && openEntry ? (
					<EntrySideEditor
						collection={collection}
						id={openEntry}
						locale={search.locale}
						folder={search.folder}
						leaveGuard={navGuard.guard}
						captureOwnSave={captureOwnSave}
						capturePublicationDeselect={capturePublicationDeselect}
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
	const preview = useEntryPreview(collection);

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
			{...preview}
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

const settingsRoutes = createSettingsRoutes(frame);

const toolsRoutes = createToolsRoutes(frame);

function PluginPageRoute() {
	const { plugin, page } = pluginPageRoute.useParams();
	// 라우터의 지금 주소는 다른 화면으로 옮기는 동안 먼저 바뀐다. 이 화면의 쿼리를 다시 적어야 떠나는 페이지에 남의 쿼리가 가지 않는다.
	const query = pluginPageRoute.useSearch();
	const { stringifySearch } = useRouter().options;
	const navGuard = useUnsavedRouteGuard((current, next) => next.pathname !== current.pathname);
	return (
		<PluginPageView plugin={plugin} page={page} search={stringifySearch?.(query) ?? ""} leaveGuard={navGuard.guard} />
	);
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
	const address = useContext(AdminAddressContext);
	return <SignInPage next={search.next} onSignedIn={(to, options) => address?.navigate(to, options)} />;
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
		trash,
		settingsRoutes,
		...toolsRoutes,
		pluginPageRoute,
		pluginFallbackRoute,
	]),
]);

/** `history`의 주소로 움직이는 라우터. `basePath`는 `normalizeAdminBasePath`를 거친, 주소 앞에 떼고 붙일 경로다. */
export function createAdminRouter(history: RouterHistory, basePath = "") {
	return createRouter({
		routeTree,
		history,
		basepath: basePath || "/",
		parseSearch: parseAdminSearch,
		rewrite: { input: ({ url }) => keepReservedSettingsSegment(url) },
		// 남는 세그먼트가 있는 주소는 가까운 부모 화면이 아니라 늘 루트의 안내 화면이 받는다.
		notFoundMode: "root",
	});
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof createAdminRouter>;
	}
	interface HistoryState extends EditorOrigin {}
}
