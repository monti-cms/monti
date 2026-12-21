import {
	Icon,
	MontiEyes,
	MontiLauncher,
	SegmentedControl,
	Sidebar,
	SidebarGroup,
	SidebarItem,
	Skeleton,
	WorkspaceShell,
} from "@monti-cms/ui";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import {
	FileText,
	Image,
	MessageSquare,
	Monitor,
	Moon,
	SlidersHorizontal,
	Sun,
	Tag,
	Trash2,
	Wrench,
} from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect } from "react";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import { entryQueries } from "../entities/entry/api/queries.ts";
import { mediaQueries } from "../entities/media/api/queries.ts";
import { configQueries, schemaQueries } from "../entities/schema/api/queries.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";

// 앱 최상위 틀(`WorkspaceShell` + `Sidebar`). 사이드바는 접으면 아이콘 줄로 남는다.
// 흰 판 아래 틀 위 유틸 바에 서는 `MontiLauncher`를 컨텍스트로 제공한다.

const COLLECTION_ICONS = { tags: Tag } as const;

export interface FrameControls {
	/** 상태 줄(`StatusBar.assistant`)에 놓을 `MontiLauncher` 버튼. */
	aiLauncher: ReactNode;
}

const FrameControlsContext = createContext<FrameControls | null>(null);

export function useFrameControls(): FrameControls {
	const value = useContext(FrameControlsContext);
	if (value === null) throw new Error("useFrameControls는 AdminFrame 안에서만 호출할 수 있다");
	return value;
}

function useActive(): string {
	const { pathname } = useLocation();
	const [first, second] = pathname.split("/").filter(Boolean);
	if (first === "c" && second !== undefined) return decodeURIComponent(second);
	return first ?? "";
}

/** 메뉴 옆 개수: 컬렉션마다 모든 폴더의 글 수(초안 포함, 목록과 같게), 미디어 파일 수. 목록 조회의 `total`만 읽는다. */
function useMenuCounts(collections: readonly string[]) {
	const client = useAdminClient();
	const entries = useQueries({
		queries: collections.map((collection) => entryQueries.list(client, { collection, draft: true, limit: 1 })),
	});
	const media = useQuery(mediaQueries.list(client, { limit: 1 }));
	return {
		collection: (index: number) => entries[index]?.data?.total,
		media: media.data?.total,
	};
}

function AdminSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
	const client = useAdminClient();
	const config = useQuery(configQueries.get(client));
	const schema = useQuery(schemaQueries.get(client));
	const m = useMessages();
	const navigate = useNavigate();
	const active = useActive();
	const [screenMode, setScreenMode] = usePref("screenMode");
	const collections = Object.entries(schema.data?.collections ?? {});
	const counts = useMenuCounts(collections.map(([name]) => name));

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
				<>
					{/* 화면 모드는 설정 화면이 생기면 그리로 옮긴다. */}
					{collapsed ? null : (
						<div className="px-1">
							<SegmentedControl
								iconOnly
								fullWidth
								aria-label={m.theme.label}
								value={screenMode}
								onValueChange={(value) => setScreenMode(value as typeof screenMode)}
								options={[
									{ value: "system", label: <Icon icon={Monitor} size="sm" />, ariaLabel: m.theme.system },
									{ value: "light", label: <Icon icon={Sun} size="sm" />, ariaLabel: m.theme.light },
									{ value: "dark", label: <Icon icon={Moon} size="sm" />, ariaLabel: m.theme.dark },
								]}
							/>
						</div>
					)}
					<SidebarGroup>
						<SidebarItem icon={Trash2} active={active === "trash"} onClick={() => navigate({ to: "/trash" })}>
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
				</>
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
				<SidebarItem icon={MessageSquare} active={active === "agent"} onClick={() => navigate({ to: "/agent" })}>
					{m.nav.agent}
				</SidebarItem>
				<SidebarItem
					icon={Wrench}
					active={active === "tools"}
					onClick={() => navigate({ to: "/tools/$tab", params: { tab: "keys" } })}
				>
					{m.nav.tools}
				</SidebarItem>
			</SidebarGroup>
		</Sidebar>
	);
}

export function AdminFrame({ children }: { children: ReactNode }) {
	const [collapsed, setCollapsed] = usePref("sidebarCollapsed");
	const ai = useAiDock();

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

	const aiLauncher = <MontiLauncher active={ai.open} badgeCount={ai.pending} onClick={ai.toggle} />;

	return (
		<FrameControlsContext.Provider value={{ aiLauncher }}>
			<WorkspaceShell>
				<div className="flex h-full min-h-0 flex-1">
					<AdminSidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
					<div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
				</div>
			</WorkspaceShell>
		</FrameControlsContext.Provider>
	);
}
