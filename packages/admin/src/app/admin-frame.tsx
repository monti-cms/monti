import {
	Button,
	Icon,
	MontiLauncher,
	SegmentedControl,
	Sidebar,
	SidebarGroup,
	SidebarItem,
	Tooltip,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import { FileText, Image, PanelLeft, SlidersHorizontal, Tag, Trash2, User, Wrench } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import { configQueries, schemaQueries } from "../entities/schema/api/queries.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";

// 사이드바 틀의 최소 껍데기(React Query 기반). 각 화면은 `src/pages/<name>/`에서 AC 승인 후 차례로 채운다.

const COLLECTION_ICONS = { tags: Tag, people: User } as const;

function useActive(): { key: string; folder?: string } {
	const { pathname } = useLocation();
	const search = useSearch({ strict: false }) as { folder?: unknown };
	const folder = typeof search.folder === "string" ? search.folder : undefined;
	const [first, second] = pathname.split("/").filter(Boolean);
	if (first === "c" && second !== undefined) return { key: decodeURIComponent(second), folder };
	if (first === "media") return { key: "media", folder };
	return { key: first ?? "" };
}

function AdminSidebar({ onToggle }: { onToggle: () => void }) {
	const client = useAdminClient();
	const config = useQuery(configQueries.get(client));
	const schema = useQuery(schemaQueries.get(client));
	const m = useMessages();
	const navigate = useNavigate();
	const active = useActive();
	const [screenMode, setScreenMode] = usePref("screenMode");
	const collections = Object.entries(schema.data?.collections ?? {});

	return (
		<Sidebar
			siteName={config.data?.name ?? "Monti"}
			onToggle={onToggle}
			footer={
				<SegmentedControl
					aria-label={m.theme.label}
					value={screenMode}
					onValueChange={(value) => setScreenMode(value as typeof screenMode)}
					options={[
						{ value: "system", label: m.theme.system },
						{ value: "light", label: m.theme.light },
						{ value: "dark", label: m.theme.dark },
					]}
				/>
			}
		>
			<SidebarGroup label={m.nav.content}>
				{collections.map(([name, collection]) => (
					<SidebarItem
						key={name}
						icon={COLLECTION_ICONS[name as keyof typeof COLLECTION_ICONS] ?? FileText}
						active={active.key === name && active.folder === undefined}
						onClick={() => navigate({ to: "/c/$collection", params: { collection: name }, search: {} })}
					>
						{collection.label ?? name}
					</SidebarItem>
				))}
				<SidebarItem
					icon={Image}
					active={active.key === "media" && active.folder === undefined}
					onClick={() => navigate({ to: "/media", search: {} })}
				>
					{m.nav.media}
				</SidebarItem>
			</SidebarGroup>
			<SidebarGroup label={m.nav.manage}>
				<SidebarItem icon={Trash2} active={active.key === "trash"} onClick={() => navigate({ to: "/trash" })}>
					{m.nav.trash}
				</SidebarItem>
				<SidebarItem
					icon={Wrench}
					active={active.key === "tools"}
					onClick={() => navigate({ to: "/tools/$tab", params: { tab: "keys" } })}
				>
					{m.nav.tools}
				</SidebarItem>
				<SidebarItem
					icon={SlidersHorizontal}
					active={active.key === "settings"}
					onClick={() => navigate({ to: "/settings/$tab", params: { tab: "site" } })}
				>
					{m.nav.settings}
				</SidebarItem>
			</SidebarGroup>
		</Sidebar>
	);
}

export function AdminFrame({ children }: { children: ReactNode }) {
	const [collapsed, setCollapsed] = usePref("sidebarCollapsed");
	const ai = useAiDock();
	const m = useMessages();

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
		<div className="flex min-h-0 flex-1 bg-surface-0">
			{collapsed ? null : (
				<aside className="flex shrink-0 p-2.5 pr-0">
					<AdminSidebar onToggle={() => setCollapsed(true)} />
				</aside>
			)}
			<main className="flex min-w-0 flex-1 flex-col overflow-auto px-8 py-6">
				<header className="mb-6 flex items-center justify-between gap-4 border-divider border-b pb-4">
					<div className="flex items-center gap-2">
						{collapsed ? (
							<Tooltip label={m.nav.openSidebar}>
								<Button
									variant="quiet"
									size="sm"
									iconOnly
									aria-label={m.nav.openSidebar}
									onClick={() => setCollapsed(false)}
								>
									<Icon icon={PanelLeft} />
								</Button>
							</Tooltip>
						) : null}
					</div>
					<MontiLauncher active={ai.open} badgeCount={ai.pending} onClick={ai.toggle} />
				</header>
				{children}
			</main>
		</div>
	);
}
