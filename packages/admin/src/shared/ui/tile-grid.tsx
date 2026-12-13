import { Checkbox, ContextMenu } from "@monti-cms/ui";
import type { HTMLAttributes, ReactNode, Ref } from "react";

/** 미디어·글 시트 공용 카드 격자 컨테이너(`minmax(184px, 1fr)` · `gap-x-4 gap-y-5`). */
export function TileGrid({ children }: { children: ReactNode }) {
	return (
		<div className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] content-start gap-x-4 gap-y-5">{children}</div>
	);
}

export interface TileCardProps {
	slot: string;
	surface?: "fill" | "subtle";
	preview: ReactNode;
	title: string;
	titleTone?: "ink" | "label" | "muted";
	titleBadge?: ReactNode;
	href: string;
	onOpen: () => void;
	meta: ReactNode;
	selected: boolean;
	active?: boolean;
	anySelected: boolean;
	checkboxLabel: string;
	onToggleSelect: (checked: boolean) => void;
	moreMenu: ReactNode;
	contextMenu: ReactNode;
	tileRef?: Ref<HTMLElement>;
	tileListeners?: HTMLAttributes<HTMLElement>;
	dragging?: boolean;
}

const FRAME_BASE =
	"relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none";

const TITLE_TONE = {
	ink: "font-semibold text-ink",
	label: "font-normal text-label",
	muted: "font-normal text-muted",
} as const;

/** 미디어 파일·글 시트 공용 그리드 카드: 144px 프레임 · 선택/활성/우클릭 테두리 · 상단 24×24 체크박스/더보기 · 하단 2줄 캡션. */
export function TileCard({
	slot,
	surface = "fill",
	preview,
	title,
	titleTone = "ink",
	titleBadge,
	href,
	onOpen,
	meta,
	selected,
	active = false,
	anySelected,
	checkboxLabel,
	onToggleSelect,
	moreMenu,
	contextMenu,
	tileRef,
	tileListeners,
	dragging = false,
}: TileCardProps) {
	const bgClass = surface === "subtle" ? "bg-surface-subtle" : "bg-fill";
	const frameStateClass = selected
		? "border-primary ring-2 ring-primary/20"
		: active
			? "border-ink ring-2 ring-ink/15 group-data-[popup-open]/tile:border-primary group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-primary/20"
			: "border-border group-hover/tile:border-control-ring group-hover/tile:shadow-1 group-data-[popup-open]/tile:border-primary group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-primary/20";

	return (
		<ContextMenu
			trigger={
				<article
					ref={tileRef}
					data-slot={slot}
					data-active={active || undefined}
					data-state={selected ? "selected" : undefined}
					data-dragging={dragging || undefined}
					className="group/tile relative flex min-w-0 flex-col gap-2 data-[dragging]:opacity-40"
					{...tileListeners}
				>
					<div className={`${FRAME_BASE} ${bgClass} ${frameStateClass}`}>{preview}</div>

					<div className="flex min-w-0 flex-col gap-0.5">
						<div className="flex min-w-0 items-center gap-1.5">
							<a
								href={href}
								draggable={false}
								title={title}
								onClick={(event) => {
									if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
									event.preventDefault();
									onOpen();
								}}
								className={`truncate rounded-sm text-type-menu no-underline outline-none after:absolute after:inset-0 after:z-0 focus-visible:outline-1 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24 ${TITLE_TONE[titleTone]}`}
							>
								{title}
							</a>
							{titleBadge}
						</div>
						{meta}
					</div>

					{/* 링크 a::after 바깥(z-10)에 두어 체크박스·… 클릭을 가로채지 않는다. */}
					<div
						className={`pointer-events-none absolute inset-x-2 top-2 z-10 flex items-center justify-between transition-opacity duration-150 motion-reduce:transition-none ${
							anySelected || selected
								? "opacity-100"
								: "opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100"
						}`}
					>
						<span
							onPointerDown={(event) => event.stopPropagation()}
							className="pointer-events-auto inline-flex size-6 items-center justify-center rounded-md bg-surface-1/95 shadow-1 ring-1 ring-border backdrop-blur-xs"
						>
							<Checkbox
								checked={selected}
								aria-label={checkboxLabel}
								onCheckedChange={(checked) => onToggleSelect(Boolean(checked))}
							/>
						</span>
						<span
							onPointerDown={(event) => event.stopPropagation()}
							className="pointer-events-auto inline-flex size-6 items-center justify-center rounded-md bg-surface-1/95 shadow-1 ring-1 ring-border backdrop-blur-xs"
						>
							{moreMenu}
						</span>
					</div>
				</article>
			}
		>
			{contextMenu}
		</ContextMenu>
	);
}
