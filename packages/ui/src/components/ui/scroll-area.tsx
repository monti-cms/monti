import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import { type ReactNode, useState } from "react";
import { OverlayHostProvider, useOverlayHost } from "../../lib/overlay-host.tsx";
import { cn } from "../../lib/utils.ts";

export interface ScrollAreaProps {
	/** 스크롤 영역 내부 콘텐츠. */
	children: ReactNode;
	/** 가로 스크롤바도 함께 표시할지 여부(기본은 세로만). */
	horizontal?: boolean;
	/** 뷰포트 안쪽 패딩·배치 프리셋(`"page"`는 PageShell 본문용). */
	layout?: "default" | "page";
	/** 아래에 더 있는 동안 끝 32px을 흐린다(`scroll-fade-bottom`). 끝에 가까워지면 흐림도 줄어 마지막 줄은 또렷하다. */
	fade?: boolean;
}

/**
 * Base UI ScrollArea 기반 커스텀 오버레이 스크롤 영역.
 * 네이티브 브라우저 스크롤바를 숨기고 카드 모서리 라운딩과 겹치지 않는 플로팅 둥근 스크롤바를 그린다.
 * 글과 함께 스크롤되고 잘리는 층(`scroll-area-layer`)을 두어, 글의 한 자리를 가리키는 `Anchored`가 거기에 선다.
 */
export function ScrollArea({ children, horizontal = false, layout = "default", fade = false }: ScrollAreaProps) {
	const [layer, setLayer] = useState<HTMLElement | null>(null);
	const [viewport, setViewport] = useState<HTMLElement | null>(null);
	return (
		<ScrollAreaPrimitive.Root
			data-slot="scroll-area"
			overflowEdgeThreshold={2}
			// 흐림 마스크가 고리까지 지우지 않게 Viewport의 초점 고리를 여기에 그린다.
			className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-block ring-focus/40 ring-inset has-[>:focus-visible]:ring-2"
		>
			<ScrollAreaPrimitive.Viewport
				ref={setViewport}
				data-slot="scroll-area-viewport"
				className={cn(
					"min-h-0 flex-1 overscroll-contain outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
					!horizontal && "overflow-x-hidden",
					fade && "scroll-fade-bottom",
				)}
			>
				<ScrollAreaPrimitive.Content
					data-slot="scroll-area-content"
					// Base UI 기본 인라인 `min-width: fit-content`가 긴 제목·경로의 말줄임을 깨고 가로 스크롤을 만들지 않게 막는다.
					style={horizontal ? undefined : { minWidth: 0, width: "100%" }}
					className={cn("relative flex min-h-full min-w-0 flex-col", layout === "page" && "gap-3 px-6 *:first:pt-4")}
				>
					<OverlayHostProvider scrollLayer={layer} viewport={viewport}>
						{children}
					</OverlayHostProvider>
					{/* `overflow-clip`이라 여기 선 것이 스크롤 길이를 늘리지 못한다. */}
					<div
						ref={setLayer}
						data-slot="scroll-area-layer"
						className="pointer-events-none absolute inset-0 z-20 overflow-clip"
					/>
				</ScrollAreaPrimitive.Content>
			</ScrollAreaPrimitive.Viewport>
			<ScrollAreaPrimitive.Scrollbar
				data-slot="scroll-area-scrollbar"
				orientation="vertical"
				className="z-20 flex w-2.5 touch-none select-none justify-center py-4 pe-1 opacity-0 transition-opacity duration-300 ease-out hover:opacity-100 hover:duration-150 active:opacity-100 data-scrolling:opacity-100 data-scrolling:duration-150"
			>
				<ScrollAreaPrimitive.Thumb
					data-slot="scroll-area-thumb"
					className="w-1 rounded-full bg-ink/20 transition-colors hover:bg-ink/38"
				/>
			</ScrollAreaPrimitive.Scrollbar>
			{horizontal ? (
				<ScrollAreaPrimitive.Scrollbar
					data-slot="scroll-area-scrollbar"
					orientation="horizontal"
					className="z-20 flex h-2.5 touch-none select-none items-center px-4 pb-1 opacity-0 transition-opacity duration-300 ease-out hover:opacity-100 hover:duration-150 active:opacity-100 data-scrolling:opacity-100 data-scrolling:duration-150"
				>
					<ScrollAreaPrimitive.Thumb
						data-slot="scroll-area-thumb"
						className="h-1 rounded-full bg-ink/20 transition-colors hover:bg-ink/38"
					/>
				</ScrollAreaPrimitive.Scrollbar>
			) : null}
			{horizontal ? <ScrollAreaPrimitive.Corner /> : null}
		</ScrollAreaPrimitive.Root>
	);
}

/** 가장 가까운 ScrollArea의 스크롤 칸. ScrollArea 밖이면 `undefined`, 칸이 생기는 중이면 `null`이다. */
export function useScrollViewport(): HTMLElement | null | undefined {
	return useOverlayHost().viewport;
}
