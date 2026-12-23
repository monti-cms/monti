import { type ComponentProps, type ReactNode, useEffect, useRef } from "react";
import { Checkbox } from "../components/ui/checkbox.tsx";
import { cn } from "../lib/utils.ts";

// 한 줄짜리 타일(44px): 아이콘 · 이름 링크(`ItemLink fit="cover"`) · 끝의 `…` 단추. 큰 카드(`TileCard`) 위 선반에 줄지어 선다.
// 우클릭 메뉴(`ContextMenu`)의 트리거 · 끌어 옮기기의 대상이 될 수 있게 `ref`와 나머지 속성(끌기 처리기 · `data-slot`)을 뿌리 요소에 그대로 준다.

const VARIANT = {
	solid:
		"group/tile justify-between gap-2 border-line bg-fill ps-3.5 pe-2 transition-[--state-layer,border-color,background-color,box-shadow,opacity] duration-150 data-[drop-target]:border-focus data-[drop-target]:bg-selected data-[popup-open]:bg-selected data-[dragging]:opacity-40",
	dashed:
		"gap-2.5 border-line border-dashed bg-transparent px-3.5 text-ink-soft hover:border-line-strong hover:text-ink data-[drop-target]:border-focus data-[drop-target]:border-solid data-[drop-target]:bg-selected",
} as const;

/** 고른 타일의 테두리(`TileCard`와 같은 3px 주색). 메뉴가 열린 테두리보다 앞선다. */
const SELECTED = "border-primary ring-2 ring-primary";
const MENU_OPEN = "data-[popup-open]:border-primary data-[popup-open]:ring-2 data-[popup-open]:ring-primary/20";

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
	/** 고른 타일(`data-state="selected"`). */
	selected?: boolean;
	/** 하나라도 골랐으면 아이콘 자리에 고르기 상자가 늘 보인다. */
	anySelected?: boolean;
	/** 고르기 상자의 접근성 이름. */
	checkboxLabel?: string;
	/** 있으면 고를 수 있는 타일이다. 아이콘 자리에 고르기 상자가 겹쳐 서서, 올리거나 초점이 안에 있으면 아이콘과 바뀐다. */
	onToggleSelect?: (checked: boolean, shiftKey: boolean) => void;
}

/** 안의 조작부 누름이 타일 끌기로 번지지 않게 막는 `ref`. */
function useStopPointerDown() {
	const ref = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const stop = (event: Event) => event.stopPropagation();
		el.addEventListener("pointerdown", stop);
		return () => el.removeEventListener("pointerdown", stop);
	}, []);
	return ref;
}

/** 올리거나 초점이 안에 있거나 메뉴가 열렸을 때만 보이는 것. */
const REVEALED =
	"opacity-0 transition-opacity duration-150 motion-reduce:transition-none group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 group-data-[popup-open]/tile:opacity-100";

/** 고르기 상자가 드러나면 물러나는 아이콘. */
const YIELDING =
	"transition-opacity duration-150 motion-reduce:transition-none group-focus-within/tile:opacity-0 group-hover/tile:opacity-0 group-data-[popup-open]/tile:opacity-0";

/** 아이콘 자리(16px)에 아이콘과 고르기 상자를 겹쳐 둔다. 둘을 바꿔도 이름이 밀리지 않고, 누르는 영역은 상자 둘레 6px까지다. */
function SelectSlot({
	icon,
	shown,
	checked,
	label,
	onToggle,
}: {
	icon: ReactNode;
	shown: boolean;
	checked: boolean;
	label?: string;
	onToggle: (checked: boolean, shiftKey: boolean) => void;
}) {
	return (
		<span className="relative inline-flex size-4 shrink-0 text-ink-soft">
			<span className={cn(YIELDING, "inline-flex", shown && "opacity-0")}>{icon}</span>
			{/* 이름 링크의 `::after` 위(z-10)에 둔다. 누름이 타일 열기나 끌기로 이어지지 않는다. */}
			<span className={cn(REVEALED, "absolute -inset-1.5 z-10 grid place-items-center", shown && "opacity-100")}>
				<Checkbox
					checked={checked}
					aria-label={label}
					onPointerDown={(event) => event.stopPropagation()}
					onClick={(event) => event.stopPropagation()}
					onToggle={(next, { shiftKey }) => onToggle(next, shiftKey)}
				/>
			</span>
		</span>
	);
}

/** 한 줄 타일. 이름 링크가 타일 전체를 누름 영역으로 덮고 초점 고리도 타일이 그린다. `trailing`은 그 위(z-10)에 선다. */
export function CompactTile({
	variant = "solid",
	icon,
	children,
	trailing,
	dropTarget,
	dragging,
	selected = false,
	anySelected = false,
	checkboxLabel,
	onToggleSelect,
	...props
}: CompactTileProps) {
	const trailingRef = useStopPointerDown();
	return (
		<article
			data-slot="compact-tile"
			data-variant={variant}
			data-drop-target={dropTarget || undefined}
			data-dragging={dragging || undefined}
			data-state={selected ? "selected" : undefined}
			className={cn(
				"state-layer relative flex h-11 w-full min-w-0 items-center rounded-control border",
				VARIANT[variant],
				selected ? SELECTED : variant === "solid" && MENU_OPEN,
				"has-[[data-fit=cover]:focus-visible]:border-focus has-[[data-fit=cover]:focus-visible]:ring-3 has-[[data-fit=cover]:focus-visible]:ring-focus/16 dark:has-[[data-fit=cover]:focus-visible]:ring-focus/24",
			)}
			{...props}
		>
			<span className="flex min-w-0 items-center gap-2.5">
				{onToggleSelect ? (
					<SelectSlot
						icon={icon}
						shown={selected || anySelected}
						checked={selected}
						label={checkboxLabel}
						onToggle={onToggleSelect}
					/>
				) : (
					<span className={cn("inline-flex shrink-0", variant === "solid" && "text-ink-soft")}>{icon}</span>
				)}
				{children}
			</span>
			{trailing ? (
				<span ref={trailingRef} className={cn(REVEALED, "relative z-10")}>
					{trailing}
				</span>
			) : null}
		</article>
	);
}
