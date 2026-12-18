import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { type ReactNode, useEffect, useInsertionEffect, useMemo, useRef, useState } from "react";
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
 * - `block-left`: 블록 왼쪽 여백, 첫 줄 높이의 가운데(블록 손잡이). 글자가 큰 제목은 첫 줄의 상자를 `spot`으로 준다.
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
/** 읽기 본문 한 줄의 높이(px). 이보다 훨씬 높은 상자는 여러 줄로 보고 첫 줄에 맞춘다. */
const PROSE_LINE = 28;

/** `exact`는 시킨 자리에 그대로 선다: 뒤집혀 글을 덮지 않고, ScrollArea 안에서 글과 함께 스크롤되고 잘린다. */
const EXACT: PositionerProps["collisionAvoidance"] = { side: "none", align: "none" };
const STAYS: PositionerProps["collisionAvoidance"] = { side: "flip", align: "shift", fallbackAxisSide: "none" };

const firstLine: PositionerProps["alignOffset"] = ({ anchor, positioner }) =>
	((anchor.height < PROSE_LINE * 2 ? anchor.height : PROSE_LINE) - positioner.height) / 2;

const coverAnchor: PositionerProps["sideOffset"] = ({ anchor }) => -anchor.height;

const PLACES: Record<
	AnchoredPlace,
	Pick<PositionerProps, "side" | "align" | "sideOffset" | "alignOffset"> & { exact: boolean }
> = {
	"block-left": { side: "left", align: "start", sideOffset: EDGE_GAP, alignOffset: firstLine, exact: true },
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
		const watch = new ResizeObserver(measure);
		for (let at: Element | null = within; at; at = at.parentElement) watch.observe(at);
		window.addEventListener("resize", measure);
		return () => {
			watch.disconnect();
			window.removeEventListener("resize", measure);
		};
	}, [within]);
	return column;
}

/** 같은 상자를 재는 동안은 같은 객체라, 글자를 칠 때마다 따라가기를 새로 시작하지 않는다. 형제 순서가 바뀌면 바로 다시 잰다. */
function useTarget(anchor: Anchor | null) {
	const measured = anchor && "spot" in anchor ? anchor : null;
	const context = measured ? measured.context : ((anchor as Element | null) ?? undefined);
	const spot = measured?.spot;
	const live = useRef(spot);
	// Positioner가 layout effect에서 바로 재므로 그보다 먼저 새 함수로 바꿔 둔다.
	useInsertionEffect(() => {
		live.current = spot;
	});
	// 블록 끌어 옮기기처럼 DOM 형제 순서가 바뀔 때 IntersectionObserver 1초 재시도를 기다리지 않고 즉시 다시 잰다.
	const [revision, setRevision] = useState(0);
	useEffect(() => {
		if (spot || !context?.parentElement || typeof MutationObserver === "undefined") return;
		const observer = new MutationObserver(() => {
			setRevision((count) => count + 1);
		});
		observer.observe(context.parentElement, { childList: true });
		return () => observer.disconnect();
	}, [spot, context]);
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
			key: `el-${revision}`,
			contextElement: context,
			getBoundingClientRect: () => context.getBoundingClientRect(),
		};
	}, [key, context, revision]);
	return virtual;
}

export interface AnchoredProps {
	/** 가리키는 곳. `null`이면 아무것도 띄우지 않는다. */
	anchor: Anchor | null;
	place: AnchoredPlace;
	/** 옆으로 벗어나지 않을 글 칸. 없으면 창이 끝이다. 가장자리에 선 것(손잡이 · 표 손잡이 · 겹친 것)에는 걸리지 않는다. */
	within?: Element | null;
	children: ReactNode;
}

/**
 * 편집기의 떠 있는 것들이 서는 자리. 스스로 판을 그리지 않고 초점도 옮기지 않는다. 판과 닫는 때는 담긴 부품과 편집기가 정한다.
 * `over-box`의 빈 곳은 누름을 아래 글로 흘려보내고, 담긴 버튼만 눌린다.
 * 글의 한 자리에 붙는 것(손잡이 · 표 도구 · 겹친 것)은 ScrollArea 안에서 쓴다. 밖에서는 잘리지 않고 창 위에 선다.
 */
export function Anchored({ anchor, place, within, children }: AnchoredProps) {
	const host = useOverlayHost();
	const column = useColumn(within);
	const { exact, ...where } = PLACES[place];
	const cover = place === "over-box";
	const target = useTarget(anchor);
	if (!target) return null;
	// 층이 아직 `null`이면 Portal이 기다린다. 층이 없는 곳(`undefined`)에서만 다른 자리로 간다.
	const layer = exact ? host.scrollLayer : host.workspaceLayer;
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
			<PopoverPrimitive.Portal container={layer === undefined ? host.container : layer}>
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
