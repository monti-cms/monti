import { type HTMLAttributes, type ReactNode, type Ref, useId } from "react";
import { Checkbox, ContextMenu, ItemLink, Radio } from "../foundation.ts";
import { cn } from "../lib/utils.ts";

// 미디어 그리드 · 글 시트 · 미디어 피커가 함께 쓰는 카드 격자와 카드.
// 카드 고르기는 어디서나 한 모양이다: 왼쪽 위 둥근 `badge` 체크박스(또는 라디오)와 3px 주색 테두리.

/** 카드 격자(`minmax(184px, 1fr)` · 가로 16px · 세로 20px 간격). 위 폴더 선반과 같은 열 리듬이라 오른쪽 끝이 맞는다. */
export function TileGrid({ ref, children }: { ref?: Ref<HTMLDivElement>; children: ReactNode }) {
	return (
		<div
			ref={ref}
			data-slot="tile-grid"
			className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] content-start gap-x-4 gap-y-5"
		>
			{children}
		</div>
	);
}

const FRAME =
	"relative flex h-36 w-full items-center justify-center overflow-hidden rounded-block border transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none";

/** 제목 링크가 키보드 초점을 받으면 카드 틀이 초점 고리를 그린다. */
const FRAME_FOCUS =
	"group-has-[[data-fit=cover]:focus-visible]/tile:border-focus group-has-[[data-fit=cover]:focus-visible]/tile:ring-3 group-has-[[data-fit=cover]:focus-visible]/tile:ring-focus/16 dark:group-has-[[data-fit=cover]:focus-visible]/tile:ring-focus/24";

/** 카드 테두리 상태. 고른 카드가 다른 상태보다 앞서고, 지나가는 상태(메뉴 열림)보다 또렷하게 3px로 선다. */
const FRAME_STATE = {
	selected: "border-primary ring-2 ring-primary",
	active:
		"border-ink ring-2 ring-ink/15 group-data-[popup-open]/tile:border-primary group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-primary/20",
	idle: "border-line group-hover/tile:border-line-strong group-data-[popup-open]/tile:border-primary group-data-[popup-open]/tile:ring-2 group-data-[popup-open]/tile:ring-primary/20",
} as const;

/** 카드 위 24px 단추(고르기 표시 · `…`)가 드러나는 때: 카드를 가리키거나, 초점이 안에 있거나, 메뉴가 열렸을 때. */
const OVERLAY =
	"absolute top-2 z-10 inline-flex transition-opacity duration-150 motion-reduce:transition-none opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100";

const stopPointer = (event: { stopPropagation: () => void }) => event.stopPropagation();

export interface TileCardProps {
	/** 카드의 `data-slot`(`media-tile` · `sheet-entry-tile`). */
	slot: string;
	/** 미리보기 틀의 바탕. 그림은 `fill`, 글 미리보기는 `block`. */
	surface?: "fill" | "block";
	/** 144px 틀 안의 그림 · 글 미리보기 · 종류 아이콘. */
	preview: ReactNode;
	title: string;
	/** `soft`는 제목 없음 · 원문 대체 제목. */
	titleTone?: "ink" | "soft";
	/** 제목 옆 표시(원문 언어 배지). */
	titleBadge?: ReactNode;
	href: string;
	/** 수식 키 없는 왼쪽 누름에 연다. 수식 키를 누르면 브라우저가 새 탭 등으로 `href`를 연다. */
	onOpen: () => void;
	/** 제목 아래 한 줄(상태 · 크기). */
	meta: ReactNode;
	selected: boolean;
	/** 상세 패널에 열린 카드. */
	active?: boolean;
	/** 하나라도 골랐으면 모든 카드의 고르기 표시가 늘 보인다. */
	anySelected: boolean;
	checkboxLabel: string;
	/** `shiftKey`는 Shift를 누른 채 골랐는지(구간 고르기). */
	onToggleSelect: (checked: boolean, shiftKey: boolean) => void;
	/** 오른쪽 위 `…` 단추(`Menu`). */
	moreMenu: ReactNode;
	/** 우클릭 메뉴 항목. */
	contextMenu: ReactNode;
	/** 우클릭 메뉴를 열고 닫은 순간을 호출자에게 알린다. */
	onContextMenuOpenChange?: (open: boolean) => void;
	/** 끌어 옮기기 대상 등록. */
	tileRef?: Ref<HTMLElement>;
	tileListeners?: Omit<HTMLAttributes<HTMLElement>, "className" | "style">;
	dragging?: boolean;
}

/** 미디어 파일 · 글 시트 공용 그리드 카드: 144px 틀 · 선택/활성/우클릭 테두리 · 상단 24px 고르기 표시/더보기 · 하단 캡션. */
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
	onContextMenuOpenChange,
	tileRef,
	tileListeners,
	dragging = false,
}: TileCardProps) {
	return (
		<ContextMenu
			onOpenChange={onContextMenuOpenChange}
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
					<div
						className={cn(
							FRAME,
							surface === "block" ? "bg-block" : "bg-fill",
							FRAME_STATE[selected ? "selected" : active ? "active" : "idle"],
							FRAME_FOCUS,
						)}
					>
						{preview}
					</div>

					<div className="flex min-w-0 flex-col gap-0.5">
						<div className="flex min-w-0 items-center gap-1.5">
							<ItemLink
								fit="cover"
								tone={titleTone === "soft" ? "soft" : "strong"}
								href={href}
								draggable={false}
								title={title}
								onMouseDown={(event) => {
									if (event.shiftKey) event.preventDefault();
								}}
								onClick={(event) => {
									if (event.shiftKey) {
										event.preventDefault();
										window.getSelection()?.removeAllRanges();
										onToggleSelect(!selected, true);
										return;
									}
									if (event.metaKey || event.ctrlKey || event.altKey || event.button !== 0) return;
									event.preventDefault();
									onOpen();
								}}
							>
								{title}
							</ItemLink>
							{titleBadge}
						</div>
						{meta}
					</div>

					{/* 링크 a::after 바깥(z-10)에 두어 체크박스·… 클릭을 가로채지 않는다. 고르는 동안에는 고르기 표시만 늘 보인다. */}
					<span
						onPointerDown={stopPointer}
						className={cn(OVERLAY, "start-2", (anySelected || selected) && "opacity-100")}
					>
						<Checkbox
							variant="badge"
							checked={selected}
							aria-label={checkboxLabel}
							onToggle={(checked, { shiftKey }) => onToggleSelect(checked, shiftKey)}
						/>
					</span>
					<span
						onPointerDown={stopPointer}
						className={cn(
							OVERLAY,
							"end-2 size-6 items-center justify-center rounded-control bg-block ring-1 ring-line",
						)}
					>
						{moreMenu}
					</span>
				</article>
			}
		>
			{contextMenu}
		</ContextMenu>
	);
}

export interface PickTileProps {
	slot: string;
	preview: ReactNode;
	title: string;
	meta: ReactNode;
	/** 여러 개를 고르는 자리면 체크박스, 하나만 고르는 자리면 라디오(감싼 `RadioGroup`의 값 `value`)다. */
	pick: { many: true; onChange: (checked: boolean) => void } | { many: false; value: string };
	checked: boolean;
}

/** 고르기만 하는 카드(미디어 피커). 카드 어디를 눌러도 골라지고, 고른 표시는 `TileCard`와 같은 자리 · 같은 둥근 표시 · 같은 테두리다. */
export function PickTile({ slot, preview, title, meta, pick, checked }: PickTileProps) {
	const id = useId();
	return (
		<article data-slot={slot} className="group/tile relative flex min-w-0 flex-col gap-2">
			<div className={cn(FRAME, "bg-fill", FRAME_STATE[checked ? "selected" : "idle"])}>{preview}</div>
			<div className="flex min-w-0 flex-col gap-0.5">
				<label
					htmlFor={id}
					title={title}
					className="cursor-pointer truncate font-semibold text-ink text-type-menu after:absolute after:inset-0"
				>
					{title}
				</label>
				{meta}
			</div>
			<span
				className={cn(
					"absolute start-2 top-2 z-10 inline-flex transition-opacity duration-150 motion-reduce:transition-none",
					checked ? "opacity-100" : "opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100",
				)}
			>
				{pick.many ? (
					<Checkbox
						id={id}
						variant="badge"
						aria-label={title}
						checked={checked}
						onCheckedChange={(next) => pick.onChange(next)}
					/>
				) : (
					<Radio id={id} variant="badge" aria-label={title} value={pick.value} />
				)}
			</span>
		</article>
	);
}
