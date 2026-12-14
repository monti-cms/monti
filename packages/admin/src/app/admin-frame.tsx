import {
	Button,
	Icon,
	MontiEyes,
	MontiLauncher,
	SegmentedControl,
	Sidebar,
	SidebarGroup,
	SidebarItem,
	Tooltip,
	WorkspaceShell,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { FileText, Image, Monitor, Moon, PanelLeft, SlidersHorizontal, Sun, Tag, Trash2, Wrench } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import { configQueries, schemaQueries } from "../entities/schema/api/queries.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";

// 앱 최상위 틀(`WorkspaceShell` + `Sidebar`). 각 화면의 `PageHeader`에 꽂을 사이드바 열기 버튼과
// 메인 카드 아래 L0 유틸 바에 서는 `MontiLauncher`를 컨텍스트로 제공한다.

const COLLECTION_ICONS = { tags: Tag } as const;

export interface FrameControls {
	/** 사이드바가 접혔을 때 `PageHeader.beforeTitle`에 놓을 열기 버튼. */
	sidebarToggle?: ReactNode;
	/** `PageShell.bottomBar`에 놓을 `MontiLauncher` 버튼. */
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
			brand={<MontiEyes size="sm" />}
			siteName={
				config.isLoading ? (
					<span
						aria-hidden="true"
						className="inline-block h-4 w-24 animate-delayed-reveal rounded-md bg-fill align-middle"
					/>
				) : (
					(config.data?.name ?? "Monti")
				)
			}
			onToggle={onToggle}
			footer={
				<div className="flex flex-col gap-1.5">
					<ul className="m-0 flex list-none flex-col gap-0.5 p-0">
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
					</ul>
					<div className="px-1">
						<SegmentedControl
							size="sm"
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
				</div>
			}
		>
			<SidebarGroup>
				{schema.isLoading && collections.length === 0 ? (
					<>
						<li aria-hidden="true" className="flex h-8 animate-delayed-reveal items-center px-2.5">
							<span className="h-3.5 w-16 rounded-md bg-fill" />
						</li>
						<li aria-hidden="true" className="flex h-8 animate-delayed-reveal items-center px-2.5">
							<span className="h-3.5 w-12 rounded-md bg-fill" />
						</li>
					</>
				) : (
					collections.map(([name, collection]) => (
						<SidebarItem
							key={name}
							icon={COLLECTION_ICONS[name as keyof typeof COLLECTION_ICONS] ?? FileText}
							active={active === name}
							onClick={() => navigate({ to: "/c/$collection", params: { collection: name }, search: {} })}
						>
							{collection.label ?? name}
						</SidebarItem>
					))
				)}
				<SidebarItem icon={Image} active={active === "media"} onClick={() => navigate({ to: "/media", search: {} })}>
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
		</Sidebar>
	);
}

function isEditorPath(pathname: string): boolean {
	const parts = pathname.split("/").filter(Boolean);
	return parts[0] === "c" && parts.length >= 3;
}

export function AdminFrame({ children }: { children: ReactNode }) {
	const [collapsed, setCollapsed] = usePref("sidebarCollapsed");
	const { pathname } = useLocation();
	const inEditor = isEditorPath(pathname);
	const [editorSidebarOpen, setEditorSidebarOpen] = useState(false);
	const ai = useAiDock();
	const m = useMessages();

	useEffect(() => {
		if (!inEditor) setEditorSidebarOpen(false);
	}, [inEditor]);

	const effectiveCollapsed = inEditor ? !editorSidebarOpen : collapsed;
	const setEffectiveCollapsed = useCallback(
		(nextCollapsed: boolean) => {
			if (inEditor) setEditorSidebarOpen(!nextCollapsed);
			else setCollapsed(nextCollapsed);
		},
		[inEditor, setCollapsed],
	);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
			if (event.key.toLowerCase() !== "b") return;
			event.preventDefault();
			setEffectiveCollapsed(!effectiveCollapsed);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [effectiveCollapsed, setEffectiveCollapsed]);

	const sidebarToggle = effectiveCollapsed ? (
		<Tooltip label={m.nav.openSidebar}>
			<Button
				variant="quiet"
				size="md"
				iconOnly
				aria-label={m.nav.openSidebar}
				onClick={() => setEffectiveCollapsed(false)}
			>
				<Icon icon={PanelLeft} />
			</Button>
		</Tooltip>
	) : undefined;

	const aiLauncher = <MontiLauncher placement="dock" active={ai.open} badgeCount={ai.pending} onClick={ai.toggle} />;

	return (
		<FrameControlsContext.Provider value={{ sidebarToggle, aiLauncher }}>
			<WorkspaceShell>
				<div className="flex h-full min-h-0 flex-1">
					{effectiveCollapsed ? null : <AdminSidebar onToggle={() => setEffectiveCollapsed(true)} />}
					<div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
				</div>
			</WorkspaceShell>
		</FrameControlsContext.Provider>
	);
}
