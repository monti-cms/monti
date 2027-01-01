import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { type FocusEvent, type ReactNode, useEffect, useInsertionEffect, useMemo, useRef, useState } from "react";
import { OverlayHostProvider, useOverlayHost } from "../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../lib/popup.ts";

// 편집기가 글 위나 여백에 무언가를 띄우는 단 하나의 길. 재기 · 따라가기 · 끝에 닿을 때의 처리는 Base UI Positioner가 한다.

/** 화면(뷰포트) 픽셀로 잰 상자. 크기를 빼면 점이다. */
export interface Spot {
	left: number;
	top: number;
	width?: number;
	height?: number;
}

/**
 * 떠 있는 것이 가리키는 곳. 요소이거나, 편집기가 잰 상자(고른 글자 · 첫 줄 · 표의 한 열)다.
 * `spot`은 스크롤하거나 창 크기가 바뀔 때마다 다시 부르므로, 부를 때마다 지금 자리를 재어 돌려준다.
 * `context`는 그 상자가 놓인 요소다. 어느 칸이 스크롤되고 크기가 바뀌는지 여기서 찾는다.
 */
export type Anchor = Element | { spot: () => Spot; context?: Element };

/**
 * 자리 이름.
 * - `block-left`: 블록 왼쪽 여백, 받은 상자 높이의 가운데(블록 손잡이). 어느 줄에 맞출지는 부르는 쪽이 상자로 정한다.
 * - `selection-above`: 고른 글자 위(서식 막대). 위에 자리가 없으면 아래로 간다.
 * - `below-start`: 글자 아래, 왼쪽 끝을 맞춘 자리(슬래시 메뉴 · 링크 카드). 아래에 자리가 없으면 위로 간다.
 * - `table-above` · `table-left`: 표의 위쪽 · 왼쪽 가장자리, 그 열 · 행의 가운데(표 손잡이).
 * - `over-box`: 상자 위에 같은 크기로 겹친다(놓을 자리 선 · 표 더하기 띠).
 */
export type AnchoredPlace =
	| "block-left"
	| "selection-above"
	| "below-start"
	| "table-above"
	| "table-left"
	| "over-box";

type PositionerProps = PopoverPrimitive.Positioner.Props;

/** 가장자리에 선 것과 그 가장자리의 사이(px). */
const EDGE_GAP = 4;
/** 떠 있는 판이 창 끝에서 떨어지는 거리(px). */
const WINDOW_PADDING = POPUP_POSITIONER.collisionPadding;

/** `exact`는 시킨 자리에 그대로 선다: 뒤집혀 글을 덮지 않고, ScrollArea 안에서 글과 함께 스크롤되고 잘린다. */
const EXACT: PositionerProps["collisionAvoidance"] = { side: "none", align: "none" };
const STAYS: PositionerProps["collisionAvoidance"] = { side: "flip", align: "shift", fallbackAxisSide: "none" };

/** 손잡이는 받은 상자 높이의 가운데. 어느 줄에 맞출지는 부르는 쪽이 정한다. */
const centred: PositionerProps["alignOffset"] = ({ anchor, positioner }) => (anchor.height - positioner.height) / 2;

const coverAnchor: PositionerProps["sideOffset"] = ({ anchor }) => -anchor.height;

const PLACES: Record<
	AnchoredPlace,
	Pick<PositionerProps, "side" | "align" | "sideOffset" | "alignOffset"> & { exact: boolean }
> = {
	"block-left": { side: "left", align: "start", sideOffset: EDGE_GAP, alignOffset: centred, exact: true },
	"selection-above": { side: "top", align: "start", sideOffset: 8, exact: false },
	"below-start": { side: "bottom", align: "start", sideOffset: 6, exact: false },
	"table-above": { side: "top", align: "center", sideOffset: EDGE_GAP, exact: true },
	"table-left": { side: "left", align: "center", sideOffset: EDGE_GAP, exact: true },
	"over-box": { side: "bottom", align: "start", sideOffset: coverAnchor, exact: true },
};

/**
 * 글 칸(`within`)의 왼쪽 끝과 너비. 옆 패널이 열려 글 칸이 크기는 그대로 자리만 옮길 수 있어, 감싼 요소들도 함께 지켜본다.
 * 위아래는 창 전체다: 글 칸으로 위아래까지 막으면 첫 줄의 막대가 글자를 덮는 쪽으로 뒤집힌다.
 */
function useColumn(within: Element | null | undefined) {
	const [column, setColumn] = useState<{ x: number; y: number; width: number; height: number }>();
	useEffect(() => {
		if (!within) {
			setColumn(undefined);
			return;
		}
		const measure = () => {
			const { left, width } = within.getBoundingClientRect();
			const height = window.innerHeight;
			setColumn((was) =>
				was?.x === left && was.width === width && was.height === height ? was : { x: left, y: 0, width, height },
			);
		};
		measure();
		let frame = 0;
		// 알림을 받은 자리에서 띄운 것을 옮기면 브라우저가 알림을 다 전하지 못했다는 오류를 낸다. 다음 프레임에 잰다.
		const watch = new ResizeObserver(() => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(measure);
		});
		for (let at: Element | null = within; at; at = at.parentElement) watch.observe(at);
		window.addEventListener("resize", measure);
		return () => {
			watch.disconnect();
			cancelAnimationFrame(frame);
			window.removeEventListener("resize", measure);
		};
	}, [within]);
	return column;
}

/** 같은 상자를 재는 동안은 같은 객체라, 글자를 칠 때마다 따라가기를 새로 시작하지 않는다. */
function useTarget(anchor: Anchor | null) {
	const measured = anchor && "spot" in anchor ? anchor : null;
	const context = measured ? measured.context : ((anchor as Element | null) ?? undefined);
	const spot = measured?.spot;
	const live = useRef(spot);
	// Positioner가 layout effect에서 바로 재므로 그보다 먼저 새 함수로 바꿔 둔다.
	useInsertionEffect(() => {
		live.current = spot;
	});
	const now = spot?.();
	const key = now ? `${now.left},${now.top},${now.width ?? 0},${now.height ?? 0}` : null;
	const virtual = useMemo(() => {
		if (key !== null) {
			return {
				key,
				contextElement: context,
				getBoundingClientRect: () => {
					const { left, top, width = 0, height = 0 } = live.current?.() ?? { left: 0, top: 0 };
					return new DOMRect(left, top, width, height);
				},
			};
		}
		if (!context) return null;
		return {
			key: "el",
			contextElement: context,
			getBoundingClientRect: () => context.getBoundingClientRect(),
		};
	}, [key, context]);
	return virtual;
}

/**
 * Base UI의 Portal은 초점이 밖으로 나가면 담긴 것을 모두 Tab 순서에서 빼고(원래 값은 `data-tabindex`에 둔다), 여는 버튼 곁의 초점 가드로만
 * 다시 넣는다. 이 판에는 여는 버튼이 없어 되돌아올 길이 끊기므로 바로 되돌린다.
 */
function keepTabStops({ currentTarget }: FocusEvent<HTMLElement>): void {
	for (const element of currentTarget.querySelectorAll<HTMLElement>("[data-tabindex]")) {
		const { tabindex } = element.dataset;
		delete element.dataset.tabindex;
		if (tabindex) element.setAttribute("tabindex", tabindex);
		else element.removeAttribute("tabindex");
	}
}

export interface AnchoredProps {
	/** 가리키는 곳. `null`이면 아무것도 띄우지 않는다. */
	anchor: Anchor | null;
	place: AnchoredPlace;
	/** 옆으로 벗어나지 않을 글 칸. 없으면 창이 끝이다. 가장자리에 선 것(손잡이 · 표 손잡이 · 겹친 것)에는 걸리지 않는다. */
	within?: Element | null;
	/** 열어서 고르거나 적고 나면 닫히는 판(슬래시 메뉴 등). 오른쪽 아래에 뜬 창(Monti 창 · 상태 줄 팝업)과 겹쳐도 메뉴처럼 그 위에 선다. */
	overPanels?: boolean;
	children: ReactNode;
}

/**
 * 편집기의 떠 있는 것들이 서는 자리. 스스로 판을 그리지 않고 초점도 옮기지 않는다. 판과 닫는 때는 담긴 부품과 편집기가 정한다.
 * `over-box`의 빈 곳은 누름을 아래 글로 흘려보내고, 담긴 버튼만 눌린다.
 * 글의 한 자리에 붙는 것(손잡이 · 표 도구 · 겹친 것)은 ScrollArea 안에서 쓴다. 밖에서는 잘리지 않고 창 위에 선다.
 */
export function Anchored({ anchor, place, within, overPanels = false, children }: AnchoredProps) {
	const host = useOverlayHost();
	const column = useColumn(within);
	const { exact, ...where } = PLACES[place];
	const cover = place === "over-box";
	const target = useTarget(anchor);
	if (!target) return null;
	// 층이 아직 `null`이면 Portal이 기다린다. 층이 없는 곳(`undefined`)에서만 메뉴와 같은 자리로 간다.
	const layer = exact ? host.scrollLayer : overPanels ? undefined : host.workspaceLayer;
	const scrolls = exact && layer !== undefined;
	return (
		<PopoverPrimitive.Root
			open
			modal={false}
			onOpenChange={(_open, details) => {
				// 늘 열려 있다. 바깥 누름과 Escape는 이 판이 쓰지 않고 화면으로 흘려보낸다.
				details.cancel();
				details.allowPropagation();
			}}
		>
			<PopoverPrimitive.Portal container={layer === undefined ? host.container : layer} onBlur={keepTabStops}>
				<PopoverPrimitive.Positioner
					data-slot="anchored"
					data-place={place}
					positionMethod={scrolls ? "absolute" : "fixed"}
					anchor={target}
					{...where}
					collisionBoundary={column}
					collisionPadding={
						column ? { top: WINDOW_PADDING, bottom: WINDOW_PADDING, left: 0, right: 0 } : WINDOW_PADDING
					}
					collisionAvoidance={exact ? EXACT : STAYS}
					// Base UI는 처음 잴 때까지 `fixed`로 둔다. 그러면 첫 자리를 층이 아니라 창에서부터 재어 한 프레임 어긋나므로 처음부터 `absolute`로 세운다.
					className={`isolate ${scrolls ? "absolute!" : ""} ${cover ? "pointer-events-none" : "pointer-events-auto"} ${exact ? "" : "data-anchor-hidden:invisible"}`}
				>
					<div
						data-slot="anchored-box"
						className={`flex items-center ${cover ? "h-(--anchor-height) w-(--anchor-width)" : ""}`}
					>
						{/* 안에서 여는 메뉴 · 팝오버까지 층에 갇혀 잘리지 않게 `body`로 돌려보낸다. */}
						<OverlayHostProvider container={host.container ?? document.body}>{children}</OverlayHostProvider>
					</div>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
