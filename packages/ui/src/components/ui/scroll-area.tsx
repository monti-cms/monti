import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import { type FocusEvent, type ReactNode, useState } from "react";
import { OverlayHostProvider, useOverlayHost } from "../../lib/overlay-host.tsx";
import { cn } from "../../lib/utils.ts";

export interface ScrollAreaProps {
	/** 스크롤 영역 내부 콘텐츠. */
	children: ReactNode;
	/** 가로 스크롤바도 함께 표시할지 여부(기본은 세로만). */
	horizontal?: boolean;
	/** 뷰포트 안쪽 패딩·배치 프리셋(`"page"`는 PageShell 본문용). */
	layout?: "default" | "page";
	/**
	 * 자체 스크롤을 켤지. 기본 `true`. `false`면 바깥 `ScrollArea`와 함께 스크롤되도록 높이를 그대로 펼치고
	 * 트리 모양만 유지한다(모드를 바꿀 때 안쪽 편집기가 새로 마운트되지 않는다).
	 */
	scroll?: boolean;
	/**
	 * 판을 자르는 모서리. 기본 `block`.
	 * 이미 잘린 틀 안의 칸(`SourceSplit`의 두 칸 · 원문 카드의 우물)은 `none`으로 모서리를 깎지 않는다.
	 */
	corner?: "block" | "none";
}

/** 스크롤 칸이 초점을 어떻게 받았는지. 받지 않았으면 `null`이다. */
type FocusOrigin = "keyboard" | "pointer" | null;

/**
 * 스크롤 칸이 키보드로 초점을 받았는지 지켜본다. 브라우저의 `:focus-visible`은 눌러서 초점을 준 뒤에도 방향키를 누르면 켜져서,
 * 글을 누르고 방향키로 읽는 동안 칸 전체에 고리가 선다. 그래서 초점을 받는 순간의 것만 본다.
 */
function useKeyboardFocus() {
	const [origin, setOrigin] = useState<FocusOrigin>(null);
	return [
		origin === "keyboard",
		{
			onFocus: ({ target, currentTarget }: FocusEvent<HTMLElement>) => {
				if (target !== currentTarget) return;
				const next = target.matches(":focus-visible") ? "keyboard" : "pointer";
				setOrigin((previous) => previous ?? next);
			},
			// 다른 창으로 갔다 돌아온 것은 초점을 새로 받은 것이 아니므로 처음 것을 지킨다.
			onBlur: ({ target, currentTarget }: FocusEvent<HTMLElement>) => {
				if (target === currentTarget && document.activeElement !== target) setOrigin(null);
			},
			onPointerDown: () => setOrigin((previous) => previous && "pointer"),
		},
	] as const;
}

/**
 * Base UI ScrollArea 기반 커스텀 오버레이 스크롤 영역.
 * 네이티브 브라우저 스크롤바를 숨기고 플로팅 둥근 스크롤바를 그린다. 스크롤바는 위아래 4px만 비우고 칸 끝까지 닿는다.
 * `layout="page"`(24px 모서리 판 바로 안의 PageShell 본문)만 12px을 비워 판 모서리를 피한다.
 * 끝은 흐리지 않고 판의 가장자리에서 그대로 잘린다.
 * 글과 함께 스크롤되고 잘리는 층(`scroll-area-layer`)을 두어, 글의 한 자리를 가리키는 `Anchored`가 거기에 선다.
 */
export function ScrollArea({
	children,
	horizontal = false,
	layout = "default",
	scroll = true,
	corner = "block",
}: ScrollAreaProps) {
	const parentHost = useOverlayHost();
	const [layer, setLayer] = useState<HTMLElement | null>(null);
	const [viewport, setViewport] = useState<HTMLElement | null>(null);
	const [keyboardFocused, focusHandlers] = useKeyboardFocus();
	const page = layout === "page";
	return (
		<ScrollAreaPrimitive.Root
			data-slot="scroll-area"
			data-scroll={scroll ? "on" : "off"}
			overflowEdgeThreshold={2}
			// Viewport의 초점 고리를 판 모서리(`corner`)를 따라 여기에 그린다.
			className={
				scroll
					? cn(
							"relative isolate flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ring-focus/40 ring-inset",
							keyboardFocused && "has-[>:focus-visible]:ring-2",
							corner === "block" && "rounded-block",
						)
					: "relative flex min-h-0 min-w-0 flex-auto flex-col"
			}
		>
			<ScrollAreaPrimitive.Viewport
				ref={setViewport}
				{...focusHandlers}
				data-slot="scroll-area-viewport"
				style={scroll ? undefined : { overflow: "visible" }}
				className={
					scroll
						? cn(
								"min-h-0 flex-1 overscroll-contain outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
								!horizontal && "overflow-x-hidden",
							)
						: "flex min-h-0 flex-auto flex-col outline-none"
				}
			>
				<ScrollAreaPrimitive.Content
					data-slot="scroll-area-content"
					// Base UI 기본 인라인 `min-width: fit-content`가 긴 제목·경로의 말줄임을 깨고 가로 스크롤을 만들지 않게 막는다.
					style={horizontal ? undefined : { minWidth: 0, width: "100%" }}
					className={cn(
						"relative flex min-w-0 flex-col",
						scroll ? "min-h-full" : "min-h-0 flex-auto",
						page && "gap-3 px-6 *:first:pt-4",
					)}
				>
					<OverlayHostProvider
						scrollLayer={scroll ? layer : parentHost.scrollLayer}
						viewport={scroll ? viewport : parentHost.viewport}
					>
						{children}
					</OverlayHostProvider>
					{/* `overflow-clip`이라 여기 선 것이 스크롤 길이를 늘리지 못한다. */}
					{scroll ? (
						<div
							ref={setLayer}
							data-slot="scroll-area-layer"
							className="pointer-events-none absolute inset-0 z-20 overflow-clip"
						/>
					) : null}
				</ScrollAreaPrimitive.Content>
			</ScrollAreaPrimitive.Viewport>
			{scroll ? (
				<ScrollAreaPrimitive.Scrollbar
					data-slot="scroll-area-scrollbar"
					orientation="vertical"
					className={cn(
						"z-20 flex w-2.5 touch-none select-none justify-center pe-1 opacity-0 transition-opacity duration-300 ease-out hover:opacity-100 hover:duration-150 active:opacity-100 data-scrolling:opacity-100 data-scrolling:duration-150",
						page ? "py-3" : "py-1",
					)}
				>
					<ScrollAreaPrimitive.Thumb
						data-slot="scroll-area-thumb"
						className="w-1 rounded-full bg-ink/20 transition-colors hover:bg-ink/38"
					/>
				</ScrollAreaPrimitive.Scrollbar>
			) : null}
			{scroll && horizontal ? (
				<ScrollAreaPrimitive.Scrollbar
					data-slot="scroll-area-scrollbar"
					orientation="horizontal"
					className={cn(
						"z-20 flex h-2.5 touch-none select-none items-center pb-1 opacity-0 transition-opacity duration-300 ease-out hover:opacity-100 hover:duration-150 active:opacity-100 data-scrolling:opacity-100 data-scrolling:duration-150",
						page ? "px-3" : "px-1",
					)}
				>
					<ScrollAreaPrimitive.Thumb
						data-slot="scroll-area-thumb"
						className="h-1 rounded-full bg-ink/20 transition-colors hover:bg-ink/38"
					/>
				</ScrollAreaPrimitive.Scrollbar>
			) : null}
			{scroll && horizontal ? <ScrollAreaPrimitive.Corner /> : null}
		</ScrollAreaPrimitive.Root>
	);
}

/** 가장 가까운 ScrollArea의 스크롤 칸. ScrollArea 밖이면 `undefined`, 칸이 생기는 중이면 `null`이다. */
export function useScrollViewport(): HTMLElement | null | undefined {
	return useOverlayHost().viewport;
}
