import type { ComponentProps, ReactNode } from "react";
import { ScrollArea } from "../components/ui/scroll-area.tsx";
import { cn, focusRing } from "../lib/utils.ts";

export interface WorkspaceShellProps {
	/** 왼쪽 주 작업 영역(사이드바+본문 또는 편집기). */
	children: ReactNode;
	/** 오른쪽 끝에 붙는 Monti AI 대화 패널(열렸을 때). 화면을 옮겨도 같은 자리에 남는다. */
	aiPanel?: ReactNode;
}

/**
 * 어드민 최상위 틀: 따뜻한 로즈-페이퍼 / 웜 다크 바탕 위에 [주 작업 영역]이 서고,
 * 열려 있을 때 오른쪽 아래에 Monti AI 플로팅 채팅 창이 뜬다.
 */
export function WorkspaceShell({ children, aiPanel }: WorkspaceShellProps) {
	return (
		<div
			data-slot="workspace-shell"
			data-monti-level="0"
			className="relative flex h-dvh min-h-0 overflow-hidden bg-surface-0 font-sans text-ink"
		>
			<div data-slot="workspace-main" className="flex min-w-0 flex-1 flex-col overflow-hidden">
				{children}
			</div>
			{aiPanel ? (
				<div
					data-slot="workspace-ai"
					className="pointer-events-none absolute end-5 bottom-5 z-40 h-[min(640px,calc(100%-5.5rem))] max-w-[calc(100%-2.5rem)] *:pointer-events-auto"
				>
					{aiPanel}
				</div>
			) : null}
		</div>
	);
}

export interface PageShellProps {
	/** 왼쪽 사이드바(접혔으면 생략). */
	sidebar?: ReactNode;
	/** 본문 폭. 목록·미디어·휴지통은 `"full"`, 설정·도구는 `"content"`(좌측 정렬 최대 640px). */
	width?: "full" | "content";
	/** 메인 24px 카드 우상단 뒤에서 빼꼼 고개를 내미는 Monti AI 런처(`MontiLauncher placement="peek"`). */
	peekingLauncher?: ReactNode;
	/** 맨 위 PageHeader. */
	header?: ReactNode;
	/** 머리 바로 아래 탭 줄(설정 · 도구 등). */
	tabs?: ReactNode;
	/** 본문 콘텐츠(표, 그리드, 설정 섹션 등). */
	children: ReactNode;
	/** 본문 아래 PageFooter. */
	footer?: ReactNode;
	/** 본문 하단 중앙에 떠 있는 일괄 작업 막대(BulkActionBar). 있을 때 하단 여백을 자동으로 확보한다. */
	floatingBar?: ReactNode;
	/** 본문 하단 중앙에 잠깐 뜨는 완료·오류 알림(Toast). `floatingBar`와 겹치지 않게 위로 비켜 선다. */
	toast?: ReactNode;
	/** 오른쪽 보조 상세 패널(FloatingPanel — 미디어 · 태그 상세 등). */
	sidePanel?: ReactNode;
}

/**
 * 목록 · 미디어 · 휴지통 · 도구 · 설정 화면의 공통 뼈대.
 * 따뜻한 `surface-0` 바탕 위에 `rounded-4xl`(24px) L1 흰 카드가 `shadow-card`와 함께 뜨고,
 * 카드 위 `34px` 띠 우상단에서 Monti 마스코트가 빼꼼 고개를 내민다.
 */
export function PageShell({
	sidebar,
	width = "full",
	peekingLauncher,
	header,
	tabs,
	children,
	footer,
	floatingBar,
	toast,
	sidePanel,
}: PageShellProps) {
	return (
		<div data-slot="page-shell" data-width={width} className="flex h-full min-h-0 flex-1">
			{sidebar}
			<div
				className={cn(
					"relative flex min-h-0 min-w-0 flex-1 gap-3 pe-3 pb-3",
					peekingLauncher ? "pt-8.5" : "pt-3",
					sidebar ? "ps-0" : "ps-3",
				)}
			>
				{peekingLauncher ? (
					<div data-slot="page-shell-peek" className="absolute end-15 top-0.5 z-0">
						{peekingLauncher}
					</div>
				) : null}
				<main
					data-slot="page-shell-main"
					data-monti-level="1"
					className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-4xl border border-border bg-surface-1 shadow-card"
				>
					<ScrollArea layout="page">
						{header}
						{tabs}
						<div
							data-slot="page-shell-body"
							className={cn(
								"flex min-w-0 flex-1 flex-col",
								width === "content" && "max-w-160 gap-8 pt-4",
								!footer && (floatingBar ? "pb-20" : "pb-6"),
							)}
						>
							{children}
						</div>
						{footer ? <div className={floatingBar ? "pb-16" : undefined}>{footer}</div> : null}
					</ScrollArea>
					{floatingBar ? (
						<div
							data-slot="page-shell-floating"
							className="motion-safe:fade-in-15 motion-safe:slide-in-from-bottom-2 pointer-events-none absolute inset-x-4 bottom-6 z-30 flex justify-center duration-150 ease-out *:pointer-events-auto motion-safe:animate-in"
						>
							{floatingBar}
						</div>
					) : null}
					{toast ? (
						<div
							data-slot="page-shell-toast"
							className={cn(
								"motion-safe:fade-in-15 motion-safe:slide-in-from-bottom-2 pointer-events-none absolute inset-x-4 z-40 flex justify-center transition-[bottom] duration-150 ease-out *:pointer-events-auto motion-safe:animate-in motion-reduce:transition-none",
								floatingBar ? "bottom-20" : "bottom-6",
							)}
						>
							{toast}
						</div>
					) : null}
				</main>
				{sidePanel}
			</div>
		</div>
	);
}

export interface HeaderCrumbButtonProps extends Omit<ComponentProps<"button">, "className" | "style"> {}

/** `PageHeader` 안의 브레드크럼 상위 항목 버튼: 제목과 같은 24px 크기(`text-type-title`)로 균형을 맞춘다. */
export function HeaderCrumbButton({ type = "button", children, ...props }: HeaderCrumbButtonProps) {
	return (
		<button
			type={type}
			data-slot="header-crumb-button"
			className={cn(
				"inline-flex h-8 cursor-pointer items-center rounded-lg px-1.5 font-semibold text-muted text-type-title outline-none transition-colors hover:bg-hover hover:text-ink",
				focusRing,
			)}
			{...props}
		>
			{children}
		</button>
	);
}

export interface PageHeaderProps {
	/** 사이드바가 접혔을 때 제목 맨 앞에 붙는 열기 버튼 등. */
	beforeTitle?: ReactNode;
	/** 화면 제목 또는 폴더 브레드크럼. */
	title: ReactNode;
	/** 제목 옆 보조 개수(`16편` 등). `tabular-nums`를 자동 적용한다. */
	meta?: ReactNode;
	/** 제목·개수 옆 보조 제어(다국어 사이트의 언어 선택기 등). */
	leading?: ReactNode;
	/** 오른쪽 도구(검색칸, `+ 새 글` 버튼 등). */
	actions?: ReactNode;
	/** 오른쪽 끝 세로 구분선 뒤에 서는 전역 도구(인라인 MontiLauncher 등). */
	trailing?: ReactNode;
}

/**
 * 화면 맨 위 1줄 머리: 구분선 없이 여백과 타이포 위계로 본문과 나눈다.
 */
export function PageHeader({ beforeTitle, title, meta, leading, actions, trailing }: PageHeaderProps) {
	return (
		<header data-slot="page-header" className="flex flex-wrap items-center justify-between gap-4">
			<div data-slot="page-header-start" className="flex min-w-44 flex-1 items-center gap-3">
				{beforeTitle}
				<h1 data-slot="page-header-title" className="m-0 flex min-w-0 items-baseline gap-2.5 text-type-title">
					<span className={typeof title === "string" ? "truncate" : "flex min-w-0 items-center"}>{title}</span>
					{meta === undefined ? null : (
						<span
							data-slot="page-header-meta"
							className="shrink-0 font-medium text-muted text-type-heading tabular-nums"
						>
							{meta}
						</span>
					)}
				</h1>
				{leading ? (
					<div data-slot="page-header-leading" className="flex shrink-0 items-center gap-2">
						{leading}
					</div>
				) : null}
			</div>
			{actions || trailing ? (
				<div data-slot="page-header-actions" className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
					{actions}
					{actions && trailing ? <span aria-hidden="true" className="mx-1 h-5 w-px flex-none bg-border" /> : null}
					{trailing}
				</div>
			) : null}
		</header>
	);
}

export interface PageFooterProps {
	/** 왼쪽 묶음(범위 요약 · 페이지 크기 선택기). */
	start?: ReactNode;
	/** 오른쪽 묶음(필터 지우기 · 이전/다음 쪽 이동). */
	end?: ReactNode;
}

/** 본문 아래 바닥글: 왼쪽에 현재 범위와 페이지 크기, 오른쪽에 필터 초기화와 쪽 이동 도구가 선다. */
export function PageFooter({ start, end }: PageFooterProps) {
	return (
		<footer
			data-slot="page-footer"
			className="flex flex-wrap items-center justify-between gap-4 pt-3 pb-5 text-label text-type-label"
		>
			<div data-slot="page-footer-start" className="flex flex-wrap items-center gap-3 tabular-nums">
				{start}
			</div>
			{end ? (
				<div data-slot="page-footer-end" className="flex flex-wrap items-center gap-3">
					{end}
				</div>
			) : null}
		</footer>
	);
}

export interface PageSectionProps {
	/** 구역 제목(`이름`, `글 쓰는 방식`, `공개 주소` 등). */
	title: ReactNode;
	children: ReactNode;
}

/** 설정 · 도구 화면에서 항목들을 제목과 함께 묶는 세로 구역. */
export function PageSection({ title, children }: PageSectionProps) {
	return (
		<section data-slot="page-section" className="flex flex-col gap-3">
			<h2 data-slot="page-section-title" className="m-0 text-type-heading">
				{title}
			</h2>
			{children}
		</section>
	);
}
