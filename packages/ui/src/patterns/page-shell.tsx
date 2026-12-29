import {
	type ComponentProps,
	createContext,
	type ReactNode,
	useContext,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { ScrollArea } from "../components/ui/scroll-area.tsx";
import { OverlayHostProvider } from "../lib/overlay-host.tsx";
import { SurfaceProvider } from "../lib/surface.tsx";
import { useNarrowWindow } from "../lib/use-narrow-window.ts";
import { cn, focusRing } from "../lib/utils.ts";

/** `WorkspaceShell`에 사이드바가 서 있는지. 사이드바가 제 오른쪽 여백(12px)을 이미 두므로 그 옆의 판은 왼쪽 여백을 겹쳐 두지 않는다. */
const WorkspaceSidebarContext = createContext(false);

/** 틀 안 판의 좌우 바깥 여백. 왼쪽에 사이드바가 있으면 왼쪽을 비우지 않는다. `PageShell`과 `EditorShell`이 함께 쓴다. */
export function useShellGutter(sidebar = false) {
	const hasWorkspaceSidebar = useContext(WorkspaceSidebarContext);
	return sidebar || hasWorkspaceSidebar ? "ps-0 pe-2" : "ps-2 pe-2";
}

export interface WorkspaceShellProps {
	/** 왼쪽 사이드바. 뜨는 창은 그 오른쪽 작업 칸 안에만 서서 사이드바를 덮지 않는다. */
	sidebar?: ReactNode;
	/** 작업 칸(본문 또는 편집기, 그 아래 상태 줄). */
	children: ReactNode;
	/**
	 * 오른쪽 아래 상태 줄 바로 위에 뜨는 창 하나(Monti 창 · 상태 줄 단추의 팝업). 화면을 옮겨도 같은 자리에 남는다.
	 * 칸은 `min(640px, 100% - 5.5rem)` 높이이고 창은 그 바닥에 붙는다: `FloatingPanel`의 `fill`은 칸을 다 채우고, `auto`는 내용 높이로 선다.
	 */
	floatingPanel?: ReactNode;
	/** 본문 하단에 일괄 작업 막대가 떠 있으면 뜨는 창을 그 위로 올린다. */
	offsetFloatingBar?: boolean;
}

/**
 * 어드민 최상위 틀: 회색 틀(frame) 바탕 위에 [사이드바 | 작업 칸]이 서고,
 * 열려 있을 때 작업 칸 오른쪽 아래에 떠 있는 창(Monti 창 · 상태 줄 팝업) 하나가 뜬다.
 * 안에서 쓰는 z-index를 스스로 가둔다(`isolate`). 그래야 `body`에 붙는 메뉴와 그 투명 막이 늘 화면 위에 선다.
 */
export function WorkspaceShell({ sidebar, children, floatingPanel, offsetFloatingBar = false }: WorkspaceShellProps) {
	const [overlays, setOverlays] = useState<HTMLElement | null>(null);
	return (
		<div
			data-slot="workspace-shell"
			data-monti-surface="frame"
			className="relative isolate flex h-dvh min-h-0 overflow-hidden bg-frame font-sans text-ink"
		>
			<OverlayHostProvider workspaceLayer={overlays}>
				{sidebar}
				<div data-slot="workspace-main" className="@container relative flex min-h-0 min-w-0 flex-1 flex-col">
					<WorkspaceSidebarContext value={Boolean(sidebar)}>{children}</WorkspaceSidebarContext>
					{/* 편집기의 서식 막대 · 슬래시 메뉴 · 링크 카드가 서는 층. 화면 위, Monti 창 아래다. */}
					<div ref={setOverlays} data-slot="workspace-overlays" className="pointer-events-none absolute inset-0 z-20" />
					<FloatingDock offsetFloatingBar={offsetFloatingBar}>{floatingPanel}</FloatingDock>
				</div>
			</OverlayHostProvider>
		</div>
	);
}

export interface FloatingDockProps {
	/** 오른쪽 아래에 뜨는 창 하나(`FloatingPanel` · `AiChatPanel`). 없으면 자리도 서지 않는다. */
	children?: ReactNode;
	/** 일괄 작업 막대(`BulkActionBar`)가 떠 있으면 그 8px 위로 올린다. */
	offsetFloatingBar?: boolean;
}

/**
 * 가장 가까운 `@container relative` 조상의 오른쪽 아래, 바닥의 40px 상태 줄 바로 위에 뜨는 창 자리. `WorkspaceShell`이 쓰고,
 * 앱 틀 없이 화면 하나만 띄울 때도 같은 자리를 세운다. 오른쪽 패널이 열려 있어도 자리를 옮기지 않고 그 위에 뜬다. 칸은 `min(640px, 100% - 5.5rem)` 높이이고 창은 그 바닥에 붙는다.
 */
export function FloatingDock({ children, offsetFloatingBar = false }: FloatingDockProps) {
	if (!children) return null;
	return (
		<div
			data-slot="workspace-floating"
			data-offset-floating-bar={offsetFloatingBar || undefined}
			className={cn(
				"pointer-events-none absolute end-5 z-40 flex max-w-[calc(100%-2.5rem)] flex-col justify-end duration-150 ease-out *:pointer-events-auto motion-safe:transition-[bottom,height]",
				offsetFloatingBar ? "bottom-27 h-[min(640px,calc(100%-9.5rem))]" : "bottom-11 h-[min(640px,calc(100%-5.5rem))]",
			)}
		>
			{children}
		</div>
	);
}

export interface PageShellProps {
	/** 왼쪽 사이드바(접혔으면 생략). */
	sidebar?: ReactNode;
	/** 폭. 표 · 격자 화면(목록 · 미디어 · 휴지통 · 도구)은 `"full"`, 폼 · 구조 화면(설정)은 머리 · 탭 · 본문을 왼쪽 기준선에서 시작하는 최대 880px 열로 묶는 `"content"`. */
	width?: "full" | "content";
	/** 흰 판 아래 틀 위 상태 줄(`StatusBar`: 언어 메뉴 · 플러그인 단추 · Monti). */
	statusBar?: ReactNode;
	/** 맨 위 PageHeader. */
	header?: ReactNode;
	/** 머리 바로 아래 탭 줄(설정 · 도구 등). `width="content"`면 아래에 열 전체 폭의 가는 선이 선다. */
	tabs?: ReactNode;
	/** 본문 콘텐츠(표, 그리드, 설정 섹션 등). */
	children: ReactNode;
	/** 본문 하단 중앙에 떠 있는 일괄 작업 막대(BulkActionBar). 있을 때 하단 여백을 자동으로 확보한다. */
	floatingBar?: ReactNode;
	/** 본문 하단 중앙에 잠깐 뜨는 완료·오류 알림(Toast). `floatingBar`와 겹치지 않게 위로 비켜 선다. */
	toast?: ReactNode;
	/** 오른쪽 보조 상세 패널(FloatingPanel — 미디어 · 태그 상세 등). 창이 1024px보다 좁으면 판 위에 뜨고, 그동안 가려진 본문은 조작할 수 없다. */
	sidePanel?: ReactNode;
	/** 좁아져도 패널이 판 위에 뜨지 않고 늘 판 옆에 선다(줄의 3분의 1까지 줄어든다). 닫을 수 없는 패널(에이전트의 지난 대화)에 쓴다. */
	sidePanelBeside?: boolean;
	/** 판 아래 여백을 두지 않는다. 상태 줄을 이 틀 밖(바로 아래)에 따로 세울 때 쓴다. */
	flushBottom?: boolean;
}

/** 패널이 본문을 가리는 순간 본문에 있던 초점을 패널로 옮기고, 걷히면 갈 곳 없는 초점을 원래 자리로 되돌린다. */
function useCoveredFocus(covered: boolean) {
	const mainRef = useRef<HTMLElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const from = document.activeElement;
		if (!covered || !(from instanceof HTMLElement) || !mainRef.current?.contains(from)) return;
		panelRef.current?.focus({ preventScroll: true });
		return () => {
			if (document.activeElement === document.body) from.focus();
		};
	}, [covered]);
	return { mainRef, panelRef };
}

/**
 * 목록 · 미디어 · 휴지통 · 도구 · 설정 화면의 공통 뼈대.
 * 회색 틀(`frame`) 바탕 위에 `rounded-block` 흰 판(`block`)이 그림자 없이 서고,
 * 아래 틀 위 상태 줄(`statusBar`)에 언어 메뉴와 Monti 버튼을 둔다. 긴 목록은 본문 끝의 `LoadMore`로 이어 부른다.
 */
export function PageShell({
	sidebar,
	width = "full",
	statusBar,
	header,
	tabs,
	children,
	floatingBar,
	toast,
	sidePanel,
	sidePanelBeside = false,
	flushBottom = false,
}: PageShellProps) {
	const covered = useNarrowWindow() && Boolean(sidePanel) && !sidePanelBeside;
	const { mainRef, panelRef } = useCoveredFocus(covered);
	const gutter = useShellGutter(Boolean(sidebar));
	const content = (
		<>
			{header}
			{tabs && width === "content" ? (
				<div data-slot="page-shell-tabs" className="border-line border-b pb-3">
					{/* 탭의 안쪽 여백(테두리 1 + 12px)만큼 당겨 첫 탭의 글자가 화면 제목과 같은 선에서 시작한다. */}
					<div className="relative -start-3.25">{tabs}</div>
				</div>
			) : (
				tabs
			)}
			<div
				data-slot="page-shell-body"
				// 좌우 여백까지 본문 칸에 담아 `PageCanvas`가 여백을 덮을 수 있다. 내용의 자리는 같다.
				className={cn(
					"-mx-6 flex min-w-0 flex-1 flex-col px-6",
					// 끝까지 내리면 본문의 마지막 버튼이 떠 있는 막대(아래 16 + 높이 44px)에 가리지 않는다.
					floatingBar ? "pb-20" : "pb-6",
				)}
			>
				{children}
			</div>
		</>
	);
	return (
		<div data-slot="page-shell" data-width={width} className="isolate flex h-full min-h-0 flex-1">
			{sidebar}
			<div
				className={cn("flex min-h-0 min-w-0 flex-1 flex-col pt-2", statusBar || flushBottom ? "pb-0" : "pb-2", gutter)}
			>
				<div className="relative flex min-h-0 min-w-0 flex-1 gap-2">
					{/* 쌓임 순서는 이 칸이 아니라 안의 판(10)과 알림(40)이 갖는다. 그래야 알림이 옆 패널(30) 위에 선다. */}
					<div className="relative flex min-h-0 min-w-0 flex-1">
						<main
							ref={mainRef}
							inert={covered}
							data-slot="page-shell-main"
							data-monti-surface="block"
							className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-block bg-block"
						>
							<SurfaceProvider value="block">
								<div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
									<ScrollArea layout="page">
										{width === "content" ? (
											// 다른 화면과 같은 왼쪽 기준선에서 시작하는, 내용이 최대 880px(`max-w-220`)인 열이다. 본문 칸이 좌우로 덮는 여백(24px씩)까지 품어 928px로 잰다.
											<div className="-mx-6 flex flex-1 flex-col">
												<div
													data-slot="page-shell-column"
													className="flex w-full min-w-0 max-w-232 flex-1 flex-col gap-3 px-6"
												>
													{content}
												</div>
											</div>
										) : (
											content
										)}
									</ScrollArea>
									{floatingBar ? (
										<div
											data-slot="page-shell-floating"
											className="motion-safe:fade-in-15 motion-safe:slide-in-from-bottom-2 pointer-events-none absolute inset-x-4 bottom-4 z-30 flex justify-center duration-150 ease-out *:pointer-events-auto motion-safe:animate-in"
										>
											{floatingBar}
										</div>
									) : null}
								</div>
							</SurfaceProvider>
						</main>
						{/* 알림은 `main` 밖에 둔다. 패널이 본문을 가린 동안에도 읽히고 `되돌리기`를 누를 수 있다. */}
						<SurfaceProvider value="block">
							{toast ? (
								<div
									data-slot="page-shell-toast"
									className={cn(
										"motion-safe:fade-in-15 motion-safe:slide-in-from-bottom-2 pointer-events-none absolute inset-x-4 z-40 flex justify-center transition-[bottom] duration-150 ease-out *:pointer-events-auto motion-safe:animate-in motion-reduce:transition-none",
										floatingBar ? "bottom-18" : "bottom-4",
									)}
								>
									{toast}
								</div>
							) : null}
						</SurfaceProvider>
					</div>
					{sidePanel ? (
						<div
							ref={panelRef}
							tabIndex={-1}
							data-slot="page-shell-side-panel"
							className={cn(
								"flex flex-none outline-none",
								sidePanelBeside
									? "max-lg:max-w-1/3"
									: "max-lg:absolute max-lg:inset-y-0 max-lg:end-0 max-lg:z-30 max-lg:max-w-[calc(100%-1rem)] max-lg:rounded-block max-lg:shadow-float",
							)}
						>
							{sidePanel}
						</div>
					) : null}
				</div>
				{statusBar}
			</div>
		</div>
	);
}

export interface HeaderCrumbButtonProps extends Omit<ComponentProps<"button">, "className" | "style"> {
	/** `"crumb"`은 상위 경로(흐린 색), `"title"`은 현재 제목·폴더 드롭다운 트리거(배경·좌측 패딩 없이 진한 색). */
	variant?: "crumb" | "title";
	/** 브레드크럼 맨 앞 항목의 좌측 패딩을 제거해 본문 시작선과 맞춘다. */
	flushStart?: boolean;
}

/** `PageHeader` 안의 브레드크럼 상위 항목·현재 제목 드롭다운 버튼: 제목과 같은 크기(`text-type-title`)로 균형을 맞춘다. 대화창 제목(`DialogTitle`) 안에서는 그 크기(`text-type-heading`)를 따른다. */
export function HeaderCrumbButton({
	type = "button",
	variant = "crumb",
	flushStart = false,
	children,
	...props
}: HeaderCrumbButtonProps) {
	return (
		<button
			type={type}
			data-slot="header-crumb-button"
			data-variant={variant}
			className={cn(
				"inline-flex h-7 min-w-0 max-w-full cursor-pointer items-center rounded-control in-data-[slot=dialog-title]:text-type-heading text-type-title outline-none",
				variant === "title"
					? "gap-1 px-0 font-bold text-ink transition-colors hover:text-ink-soft"
					: cn(
							"min-w-6 font-semibold text-ink-soft hover:text-ink",
							flushStart ? "ps-0 pe-1.5 transition-colors" : "state-layer px-1.5",
						),
				focusRing,
			)}
			{...props}
		>
			{children}
		</button>
	);
}

export interface PageHeaderProps {
	/** 화면 제목 또는 폴더 브레드크럼. */
	title: ReactNode;
	/** 제목 옆 보조 개수(`16편` 등). `tabular-nums`를 자동 적용한다. */
	meta?: ReactNode;
	/** 오른쪽 도구(검색칸, `+ 새 글` 버튼 등). */
	actions?: ReactNode;
}

/**
 * 화면 맨 위 1줄 머리: 구분선 없이 여백과 타이포 위계로 본문과 나눈다. 버튼이 없어도 버튼 한 줄 높이를 지켜 탭을 바꿀 때 본문이 움직이지 않는다.
 */
export function PageHeader({ title, meta, actions }: PageHeaderProps) {
	return (
		<header data-slot="page-header" className="flex flex-wrap items-center justify-between gap-4">
			<div data-slot="page-header-start" className="flex min-h-8 min-w-44 flex-1 items-center gap-3">
				<h1
					data-slot="page-header-title"
					className="m-0 flex min-w-0 max-w-full items-baseline gap-2.5 text-type-title"
				>
					<span className={typeof title === "string" ? "truncate" : "flex min-w-0 max-w-full items-center"}>
						{title}
					</span>
					{meta === undefined ? null : (
						<span
							data-slot="page-header-meta"
							className="shrink-0 font-medium text-ink-soft text-type-heading tabular-nums"
						>
							{meta}
						</span>
					)}
				</h1>
			</div>
			{actions ? (
				<div data-slot="page-header-actions" className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
					{actions}
				</div>
			) : null}
		</header>
	);
}

export interface PageSectionProps {
	/** 구역 제목(`이름`, `글 쓰는 방식`, `공개 주소` 등). */
	title: ReactNode;
	/** 오른쪽 끝에 서는 버튼 · 도구(`+ 언어 추가`, `되돌리기` · `저장`). */
	actions?: ReactNode;
	/** `stack`(기본)은 제목 아래에 본문을 쌓고, `split`은 제목을 왼쪽 168px 열에, 본문을 오른쪽 열에 나란히 둔다. */
	layout?: "stack" | "split";
	children: ReactNode;
}

/** 설정 · 도구 화면에서 항목들을 제목과 함께 묶는 구역. */
export function PageSection({ title, actions, layout = "stack", children }: PageSectionProps) {
	if (layout === "split") {
		return (
			<SplitSection title={title} actions={actions}>
				{children}
			</SplitSection>
		);
	}
	const heading = (
		<h2 data-slot="page-section-title" className="m-0 min-w-0 text-type-heading">
			{title}
		</h2>
	);
	return (
		<section data-slot="page-section" className="flex flex-col gap-3">
			{actions ? (
				<div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
					{heading}
					<div data-slot="page-section-actions" className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
						{actions}
					</div>
				</div>
			) : (
				heading
			)}
			{children}
		</section>
	);
}

/** 두 열의 폭 · 사이 · 접히는 조건이 `RailLayout`과 같아, 레일이 있는 화면과 같은 세로축에 선다. 제목은 버튼이 있으면 버튼과, 없으면 본문의 첫 글줄과 나란하고, 접히면 `stack`과 같은 모습이다. */
function SplitSection({ title, actions, children }: Omit<PageSectionProps, "layout">) {
	return (
		<section data-slot="page-section" data-layout="split" className="@container">
			<div
				className={cn(
					"grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-3 lg:@md:grid-cols-[auto_minmax(0,1fr)] lg:@md:gap-x-8",
					!actions && "lg:@md:items-baseline",
				)}
			>
				<h2
					data-slot="page-section-title"
					className={cn("m-0 min-w-0 text-type-heading lg:@md:w-42", actions && "self-center")}
				>
					{title}
				</h2>
				{actions ? (
					<div
						data-slot="page-section-actions"
						className="flex min-h-8 min-w-0 flex-wrap items-center justify-end gap-2"
					>
						{actions}
					</div>
				) : null}
				<div
					data-slot="page-section-body"
					className="col-span-2 flex min-w-0 flex-col gap-3 lg:@md:col-span-1 lg:@md:col-start-2"
				>
					{children}
				</div>
			</div>
		</section>
	);
}
