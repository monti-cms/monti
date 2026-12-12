import {
	Button,
	Icon,
	MontiLauncher,
	SegmentedControl,
	Sidebar,
	SidebarGroup,
	SidebarItem,
	Toast,
	Tooltip,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import { FileText, Image, PanelLeft, SlidersHorizontal, Tag, Trash2, User, Wrench } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import { collectionRows, mediaFolderItems } from "../entities/folder/model/tree.ts";
import { configQueries } from "../entities/schema/api/queries.ts";
import { useAdminClient, useFixtures } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";
import type { ToastState } from "../shared/ui/toast.ts";

// 사이드바 틀의 화면들(목록 · 미디어 · 도구 · 휴지통 · 설정)이 함께 쓰는 틀: 왼쪽 떠 있는 사이드바, 오른쪽 본문 칸,
// 본문 맨 위의 머리 줄(제목 · 수 · 할 일 · Monti 알약). 편집 화면은 이 틀 밖에 서지만 Monti 알약은 함께 쓴다.

const COLLECTION_ICONS = { document: FileText, tag: Tag, person: User } as const;

/** 지금 주소가 가리키는 사이드바 항목. */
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
	const fixtures = useFixtures();
	// 사이트 이름은 클라이언트에서 읽는다. 읽는 동안은 픽스처의 이름을 그대로 보인다(임시 다리, Slice 2-B에서 정리).
	const config = useQuery(configQueries.get(useAdminClient()));
	const m = useMessages();
	const navigate = useNavigate();
	const active = useActive();
	const [screenMode, setScreenMode] = usePref("screenMode");
	const rows = collectionRows(fixtures);
	const mediaFolders = active.key === "media" ? mediaFolderItems(fixtures) : [];
	const openCollection = (collection: string, folder?: string) =>
		navigate({ to: "/c/$collection", params: { collection }, search: folder === undefined ? {} : { folder } });
	const openMedia = (folder?: string) => navigate({ to: "/media", search: folder === undefined ? {} : { folder } });
	return (
		<Sidebar
			siteName={config.data?.name ?? fixtures.siteName}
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
				{rows.flatMap((row) => [
					<SidebarItem
						key={row.name}
						icon={COLLECTION_ICONS[row.icon]}
						count={row.count}
						active={active.key === row.name && active.folder === undefined}
						onClick={() => openCollection(row.name)}
					>
						{row.label}
					</SidebarItem>,
					...(active.key === row.name
						? row.folders.map((folder) => (
								<SidebarItem
									key={folder.id}
									depth={folder.depth}
									count={folder.count}
									active={active.key === row.name && active.folder === folder.id}
									onClick={() => openCollection(row.name, folder.id)}
								>
									{folder.name}
								</SidebarItem>
							))
						: []),
				])}
				<SidebarItem
					icon={Image}
					count={fixtures.media.length}
					active={active.key === "media" && active.folder === undefined}
					onClick={() => openMedia()}
				>
					{m.nav.media}
				</SidebarItem>
				{mediaFolders.map((folder) => (
					<SidebarItem
						key={folder.id}
						depth={folder.depth}
						count={folder.count}
						active={active.key === "media" && active.folder === folder.id}
						onClick={() => openMedia(folder.id)}
					>
						{folder.name}
					</SidebarItem>
				))}
			</SidebarGroup>
			<SidebarGroup label={m.nav.manage}>
				<SidebarItem
					icon={Trash2}
					count={fixtures.trash.length}
					active={active.key === "trash"}
					onClick={() => navigate({ to: "/trash" })}
				>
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

/** 사이드바 틀: 왼쪽 사이드바(⌘B로 접고 펼친다), 가운데 본문 칸, 오른쪽에 붙는 패널(파일 상세 등). */
export function AdminFrame({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
	const [collapsed, setCollapsed] = usePref("sidebarCollapsed");
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented) return;
			if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
			if (event.key.toLowerCase() !== "b") return;
			const target = event.target as HTMLElement | null;
			if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
			event.preventDefault();
			setCollapsed(!collapsed);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [collapsed, setCollapsed]);

	return (
		<div className="flex h-full gap-3 p-3">
			{collapsed ? null : <AdminSidebar onToggle={() => setCollapsed(true)} />}
			<main className="relative flex min-w-0 flex-1 flex-col overflow-y-auto px-8 pt-6 pb-20">{children}</main>
			{aside ? <div className="flex flex-none">{aside}</div> : null}
		</div>
	);
}

/** Monti AI를 여닫는 눈 알약. 곁의 주요 버튼(36px)과 같은 높이이고, 승인을 기다리는 일이 있으면 숫자 점이 붙는다. */
export function MontiPill() {
	const ai = useAiDock();
	const m = useMessages();
	return (
		<Tooltip label={m.ai.tooltip}>
			<MontiLauncher
				size="lg"
				ariaLabel={m.ai.open}
				state={ai.thinking ? "thinking" : "idle"}
				badgeCount={ai.pending || undefined}
				active={ai.open}
				onClick={ai.toggle}
			/>
		</Tooltip>
	);
}

/** 머리 줄 끝, 할 일 버튼들과 Monti 알약 사이의 세로 선. */
export function HeaderDivider() {
	return <span aria-hidden="true" className="h-4.5 w-px flex-none bg-border" />;
}

export interface PageHeaderProps {
	title: ReactNode;
	/** 제목 곁의 흐린 수(`16편`). */
	count?: ReactNode;
	/** 오른쪽 할 일들. 끝에 구분선과 Monti 알약이 붙는다. */
	children?: ReactNode;
}

/** 본문 맨 위 머리 줄: 왼쪽에 (접혔을 때 사이드바 열기 버튼 ·) 제목과 수, 오른쪽에 할 일 · 구분선 · Monti 알약. */
export function PageHeader({ title, count, children }: PageHeaderProps) {
	const m = useMessages();
	const [collapsed, setCollapsed] = usePref("sidebarCollapsed");
	return (
		<header className="flex min-h-9 flex-none items-center justify-between gap-4">
			<div className="flex min-w-0 items-center gap-2">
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
				<h1 className="m-0 flex min-w-0 items-baseline gap-3 text-type-title">
					<span className="truncate">{title}</span>
					{count === undefined ? null : <span className="flex-none text-muted text-type-body">{count}</span>}
				</h1>
			</div>
			<div className="flex flex-none items-center gap-3">
				{children}
				{children ? <HeaderDivider /> : null}
				<MontiPill />
			</div>
		</header>
	);
}

/** 잠깐 뜨는 완료 알림을 화면 아래 가운데에 놓는다. 실행 취소·열기 같은 버튼이 함께 올 수 있다. */
export function PageToast({ toast }: { toast: ToastState | undefined }) {
	if (toast === undefined) return null;
	return (
		<div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center *:pointer-events-auto">
			<Toast>
				<span>{toast.message}</span>
				{toast.action ? (
					<Button variant="quiet" size="sm" onClick={toast.action.onClick}>
						{toast.action.label}
					</Button>
				) : null}
			</Toast>
		</div>
	);
}
