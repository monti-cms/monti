import type { ComponentProps, PointerEvent, ReactNode } from "react";
import { cn } from "../lib/utils.ts";

// 한 줄짜리 타일(44px): 아이콘 · 이름 링크(`ItemLink fit="cover"`) · 끝의 `…` 단추. 큰 카드(`TileCard`) 위 선반에 줄지어 선다.
// 우클릭 메뉴(`ContextMenu`)의 트리거 · 끌어 옮기기의 대상이 될 수 있게 `ref`와 나머지 속성(끌기 처리기 · `data-slot`)을 뿌리 요소에 그대로 준다.

const VARIANT = {
	solid:
		"group/tile justify-between gap-2 border-line bg-fill ps-3.5 pe-2 transition-[--state-layer,border-color,background-color,box-shadow,opacity] duration-150 data-[drop-target]:border-focus data-[popup-open]:border-primary data-[drop-target]:bg-selected data-[popup-open]:bg-selected data-[dragging]:opacity-40 data-[popup-open]:ring-2 data-[popup-open]:ring-primary/20",
	dashed:
		"gap-2.5 border-line border-dashed bg-transparent px-3.5 text-ink-soft hover:border-line-strong hover:text-ink data-[drop-target]:border-focus data-[drop-target]:border-solid data-[drop-target]:bg-selected",
} as const;

export interface CompactTileProps extends Omit<ComponentProps<"article">, "className" | "style" | "children"> {
	/** `solid`(기본)는 채운 타일, `dashed`는 점선 테두리의 이동 타일(상위로 가기)로 흐린 글자가 올리면 진해진다. */
	variant?: keyof typeof VARIANT;
	/** 이름 앞 아이콘(`<Icon size="sm" />`). `solid`에서는 흐리고, `dashed`에서는 글자 색을 따른다. */
	icon: ReactNode;
	/** 이름 링크(`ItemLink fit="cover"`). */
	children: ReactNode;
	/** 끝의 단추(`…` 메뉴). 올리거나 초점이 안에 있거나 메뉴가 열렸을 때만 보이고, 누름이 끌기로 시작하지 않게 막는다. */
	trailing?: ReactNode;
	/** 끌어 온 항목을 놓을 수 있는 대상 강조(`data-drop-target`). */
	dropTarget?: boolean;
	/** 끌고 있는 원본 타일을 흐리게(`data-dragging`). */
	dragging?: boolean;
}

const stopPointer = (event: PointerEvent) => event.stopPropagation();

/** 한 줄 타일. 이름 링크가 타일 전체를 누름 영역으로 덮고 초점 고리도 타일이 그린다. `trailing`은 그 위(z-10)에 선다. */
export function CompactTile({
	variant = "solid",
	icon,
	children,
	trailing,
	dropTarget,
	dragging,
	...props
}: CompactTileProps) {
	return (
		<article
			data-slot="compact-tile"
			data-variant={variant}
			data-drop-target={dropTarget || undefined}
			data-dragging={dragging || undefined}
			className={cn(
				"state-layer relative flex h-11 w-full min-w-0 items-center rounded-control border",
				VARIANT[variant],
				"has-[[data-fit=cover]:focus-visible]:border-focus has-[[data-fit=cover]:focus-visible]:ring-3 has-[[data-fit=cover]:focus-visible]:ring-focus/16 dark:has-[[data-fit=cover]:focus-visible]:ring-focus/24",
			)}
			{...props}
		>
			<span className="flex min-w-0 items-center gap-2.5">
				<span className={cn("inline-flex shrink-0", variant === "solid" && "text-ink-soft")}>{icon}</span>
				{children}
			</span>
			{trailing ? (
				<span
					onPointerDown={stopPointer}
					className="relative z-10 opacity-0 transition-opacity duration-150 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100"
				>
					{trailing}
				</span>
			) : null}
		</article>
	);
}
