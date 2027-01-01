import { MontiEyes, Sidebar, SidebarGroup, SidebarItem, Skeleton, Toast, WorkspaceShell } from "@monti-cms/ui";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { FileText, Image, Puzzle, SlidersHorizontal, Tag, Trash2, Wrench } from "lucide-react";
import { type ReactNode, useEffect, useMemo } from "react";
import { entryQueries } from "../entities/entry/api/queries.ts";
import { mediaQueries } from "../entities/media/api/queries.ts";
import { usePluginApi } from "../entities/plugin/api/plugin-api.ts";
import { pluginPageRouteKey, type ResolvedPluginPage, resolvePluginPages } from "../entities/plugin/model/pages.ts";
import type { AdminPluginPage } from "../entities/plugin/plugin.ts";
import { PluginErrorBoundary } from "../entities/plugin/ui/plugin-error-boundary.tsx";
import { usePlugins } from "../entities/plugin/ui/plugins-provider.tsx";
import { StatusBarFloating } from "../entities/plugin/ui/status-bar-floating.tsx";
import { StatusBarProvider, useStatusBarState } from "../entities/plugin/ui/status-bar-store.tsx";
import { StatusBarView } from "../entities/plugin/ui/status-bar-view.tsx";
import { configQueries, schemaQueries } from "../entities/schema/api/queries.ts";
import { trashQueries } from "../entities/trash/api/queries.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
import { useLanguage, useMessages } from "../shared/i18n/i18n.tsx";
import { AppNoticeProvider, useAppNoticeValue, useOptionalAppNotice } from "../shared/lib/app-notice.tsx";
import { usePref } from "../shared/settings/prefs.ts";
import { SessionGuard } from "./session-guard.tsx";

// 앱 최상위 틀(`WorkspaceShell` + `Sidebar`). 사이드바는 접으면 아이콘 줄로 남는다.
// 화면 아래 공통 상태 줄과 우하단 창은 여기 하나만 서서, 화면을 옮겨도 열린 팝업이 남는다.

const COLLECTION_ICONS = { tags: Tag } as const;

function safeDecode(segment: string): string {
	try {
		return decodeURIComponent(segment);
	} catch {
		return segment;
	}
}

function useActive(): string {
	const { pathname } = useLocation();
	const segments = pathname.split("/").filter(Boolean);
	const [first, second, third] = segments;
	if (first === "c" && second !== undefined) return safeDecode(second);
	if (first === "p" && segments.length === 3 && second !== undefined && third !== undefined) {
		return `p:${pluginPageRouteKey(safeDecode(second), safeDecode(third))}`;
	}
	return first ?? "";
}

function SidebarPluginItemWithBadge({
	resolved,
	active,
	onClick,
}: {
	resolved: ResolvedPluginPage<AdminPluginPage>;
	active: boolean;
	onClick: () => void;
}) {
	const api = usePluginApi();
	const badge = resolved.page.useBadge?.(api);
	return (
		<SidebarItem
			icon={resolved.page.icon ?? Puzzle}
			count={badge !== undefined && badge > 0 ? badge : undefined}
			active={active}
			onClick={onClick}
		>
			{resolved.label}
		</SidebarItem>
	);
}

function SidebarPluginItem({
	resolved,
	active,
	onClick,
}: {
	resolved: ResolvedPluginPage<AdminPluginPage>;
	active: boolean;
	onClick: () => void;
}) {
	const plain = (
		<SidebarItem icon={resolved.page.icon ?? Puzzle} active={active} onClick={onClick}>
			{resolved.label}
		</SidebarItem>
	);
	if (resolved.page.useBadge === undefined) return plain;
	return (
		<PluginErrorBoundary fallback={plain}>
			<SidebarPluginItemWithBadge resolved={resolved} active={active} onClick={onClick} />
		</PluginErrorBoundary>
	);
}

/**
 * 메뉴 옆 개수: 컬렉션마다 모든 폴더의 글 수(초안 포함, 목록과 같게), 미디어 파일 수. 목록 조회의 `total`만 읽는다. 저장소가 없는
 * 사이트의 서버는 미디어 조회를 거절하므로, 저장소가 있다고 확인한 뒤에만(`hasStorage`) 읽는다.
 */
function useMenuCounts(collections: readonly string[], hasStorage: boolean) {
	const client = useAdminClient();
	const entries = useQueries({
		queries: collections.map((collection) => entryQueries.list(client, { collection, draft: true, limit: 1 })),
	});
	const media = useQuery({ ...mediaQueries.list(client, { limit: 1 }), enabled: hasStorage });
	const trash = useQuery(trashQueries.list(client));
	const trashCount = trash.data?.length;
	return {
		collection: (index: number) => entries[index]?.data?.total,
		media: media.data?.total,
		trash: trashCount && trashCount > 0 ? trashCount : undefined,
	};
}

function AdminSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
	const client = useAdminClient();
	const config = useQuery(configQueries.get(client));
	const schema = useQuery(schemaQueries.get(client));
	const language = useLanguage();
	const m = useMessages();
	const navigate = useNavigate();
	const active = useActive();
	const plugins = usePlugins();
	const pluginPages = useMemo(() => resolvePluginPages(plugins, language), [plugins, language]);
	const collections = Object.entries(schema.data?.collections ?? {});
	const counts = useMenuCounts(
		collections.map(([name]) => name),
		config.data?.storage !== undefined,
	);

	return (
		<Sidebar
			brand={<MontiEyes size="sm" />}
			siteName={
				config.isLoading ? (
					<span className="inline-flex w-24 align-middle">
						<Skeleton corner="mark" height="line" motion="delayed" />
					</span>
				) : (
					(config.data?.name ?? "Monti")
				)
			}
			collapsed={collapsed}
			onToggle={onToggle}
			toggleLabel={collapsed ? m.nav.openSidebar : m.nav.closeSidebar}
			footer={
				<SidebarGroup>
					<SidebarItem
						icon={Trash2}
						count={counts.trash}
						active={active === "trash"}
						onClick={() => navigate({ to: "/trash" })}
					>
						{m.nav.trash}
					</SidebarItem>
					<SidebarItem
						icon={SlidersHorizontal}
						active={active === "settings"}
						onClick={() => navigate({ to: "/settings/$tab", params: { tab: "site" } })}
					>
						{m.nav.settings}
					</SidebarItem>
				</SidebarGroup>
			}
		>
			<SidebarGroup>
				{schema.isLoading && collections.length === 0 ? (
					<>
						<li aria-hidden="true" className="flex h-8 animate-delayed-reveal items-center px-2.5">
							<span className="w-full max-w-16">
								<Skeleton corner="mark" height="text" />
							</span>
						</li>
						<li aria-hidden="true" className="flex h-8 animate-delayed-reveal items-center px-2.5">
							<span className="w-full max-w-12">
								<Skeleton corner="mark" height="text" />
							</span>
						</li>
					</>
				) : (
					collections.map(([name, collection], index) => (
						<SidebarItem
							key={name}
							icon={COLLECTION_ICONS[name as keyof typeof COLLECTION_ICONS] ?? FileText}
							count={counts.collection(index)}
							active={active === name}
							onClick={() => navigate({ to: "/c/$collection", params: { collection: name }, search: {} })}
						>
							{collection.label ?? name}
						</SidebarItem>
					))
				)}
				<SidebarItem
					icon={Image}
					count={counts.media}
					active={active === "media"}
					onClick={() => navigate({ to: "/media", search: {} })}
				>
					{m.nav.media}
				</SidebarItem>
				<SidebarItem
					icon={Wrench}
					active={active === "tools"}
					onClick={() => navigate({ to: "/tools/$tab", params: { tab: "keys" } })}
				>
					{m.nav.tools}
				</SidebarItem>
			</SidebarGroup>
			{pluginPages.length > 0 ? (
				<SidebarGroup>
					{pluginPages.map((resolved) => (
						<SidebarPluginItem
							key={resolved.routeKey}
							resolved={resolved}
							active={active === `p:${resolved.routeKey}`}
							onClick={() =>
								navigate({ to: "/p/$plugin/$page", params: { plugin: resolved.plugin, page: resolved.id } })
							}
						/>
					))}
				</SidebarGroup>
			) : null}
		</Sidebar>
	);
}

export function AdminFrame({ children }: { children: ReactNode }) {
	const hasAppNotice = useOptionalAppNotice() !== null;
	const inner = (
		<StatusBarProvider>
			<FrameShell>{children}</FrameShell>
		</StatusBarProvider>
	);
	return <SessionGuard>{hasAppNotice ? inner : <AppNoticeProvider>{inner}</AppNoticeProvider>}</SessionGuard>;
}

function FrameShell({ children }: { children: ReactNode }) {
	const [collapsed, setCollapsed] = usePref("sidebarCollapsed");
	const { popup, floatingBarOpen } = useStatusBarState();
	const appNotice = useAppNoticeValue();

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
			if (event.key.toLowerCase() !== "b") return;
			event.preventDefault();
			setCollapsed(!collapsed);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [collapsed, setCollapsed]);

	return (
		<WorkspaceShell
			sidebar={<AdminSidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />}
			offsetFloatingBar={floatingBarOpen}
			floatingPanel={popup === null ? undefined : <StatusBarFloating />}
		>
			<div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
				{children}
				{appNotice ? (
					<div
						data-slot="app-frame-toast"
						className={
							floatingBarOpen
								? "motion-safe:fade-in-15 motion-safe:slide-in-from-bottom-2 pointer-events-none absolute inset-x-4 bottom-18 z-40 flex justify-center transition-[bottom] duration-150 ease-out *:pointer-events-auto motion-safe:animate-in motion-reduce:transition-none"
								: "motion-safe:fade-in-15 motion-safe:slide-in-from-bottom-2 pointer-events-none absolute inset-x-4 bottom-4 z-40 flex justify-center transition-[bottom] duration-150 ease-out *:pointer-events-auto motion-safe:animate-in motion-reduce:transition-none"
						}
					>
						<Toast>
							<span>{appNotice.message}</span>
						</Toast>
					</div>
				) : null}
			</div>
			<StatusBarView />
		</WorkspaceShell>
	);
}
