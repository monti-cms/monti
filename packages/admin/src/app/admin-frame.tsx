import {
	Button,
	Icon,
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
import { createContext, type ReactNode, useContext, useEffect } from "react";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import { configQueries, schemaQueries } from "../entities/schema/api/queries.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";

// 앱 최상위 틀(`WorkspaceShell` + `Sidebar`). 각 화면의 `PageHeader`에 꽂을 사이드바 열기 버튼과
// 오른쪽 끝 `MontiLauncher`를 컨텍스트로 제공하고, `routes.tsx`가 페이지 props로 전달해 FSD 경계를 지킨다.

const COLLECTION_ICONS = { tags: Tag } as const;

export interface FrameControls {
	/** 사이드바가 접혔을 때 `PageHeader.beforeTitle`에 놓을 열기 버튼. */
	sidebarToggle?: ReactNode;
	/** `PageHeader.trailing` 오른쪽 끝에 놓을 `MontiLauncher` 버튼. */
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
			siteName={config.data?.name ?? "Monti"}
			onToggle={onToggle}
			footer={
				<div className="flex flex-col gap-0.5">
					<ul className="m-0 flex list-none flex-col gap-0.5 p-0">
						<SidebarItem icon={Trash2} active={active === "trash"} onClick={() => navigate({ to: "/trash" })}>
							{m.nav.trash}
						</SidebarItem>
					</ul>
					<div className="flex items-center gap-1.5">
						<ul className="m-0 min-w-0 flex-1 list-none p-0">
							<SidebarItem
								icon={SlidersHorizontal}
								active={active === "settings"}
								onClick={() => navigate({ to: "/settings/$tab", params: { tab: "site" } })}
							>
								{m.nav.settings}
							</SidebarItem>
						</ul>
						<SegmentedControl
							size="sm"
							iconOnly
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
				{collections.map(([name, collection]) => (
					<SidebarItem
						key={name}
						icon={COLLECTION_ICONS[name as keyof typeof COLLECTION_ICONS] ?? FileText}
						active={active === name}
						onClick={() => navigate({ to: "/c/$collection", params: { collection: name }, search: {} })}
					>
						{collection.label ?? name}
					</SidebarItem>
				))}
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

	const sidebarToggle = collapsed ? (
		<Tooltip label={m.nav.openSidebar}>
			<Button variant="quiet" size="sm" iconOnly aria-label={m.nav.openSidebar} onClick={() => setCollapsed(false)}>
				<Icon icon={PanelLeft} />
			</Button>
		</Tooltip>
	) : undefined;

	const aiLauncher = <MontiLauncher size="md" active={ai.open} badgeCount={ai.pending} onClick={ai.toggle} />;

	return (
		<FrameControlsContext.Provider value={{ sidebarToggle, aiLauncher }}>
			<WorkspaceShell>
				<div className="flex h-full min-h-0 flex-1">
					{collapsed ? null : <AdminSidebar onToggle={() => setCollapsed(true)} />}
					<div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
				</div>
			</WorkspaceShell>
		</FrameControlsContext.Provider>
	);
}
