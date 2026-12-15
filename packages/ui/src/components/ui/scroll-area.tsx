import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils.ts";

export interface ScrollAreaProps {
	/** 스크롤 영역 내부 콘텐츠. */
	children: ReactNode;
	/** 가로 스크롤바도 함께 표시할지 여부(기본은 세로만). */
	horizontal?: boolean;
	/** 뷰포트 안쪽 패딩·배치 프리셋(`"page"`는 PageShell 본문용). */
	layout?: "default" | "page";
}

/**
 * Base UI ScrollArea 기반 커스텀 오버레이 스크롤 영역.
 * 네이티브 브라우저 스크롤바를 숨기고 카드 모서리 라운딩과 겹치지 않는 플로팅 둥근 스크롤바를 그린다.
 */
export function ScrollArea({ children, horizontal = false, layout = "default" }: ScrollAreaProps) {
	return (
		<ScrollAreaPrimitive.Root
			data-slot="scroll-area"
			className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
		>
			<ScrollAreaPrimitive.Viewport
				data-slot="scroll-area-viewport"
				className={cn(
					"min-h-0 flex-1 overscroll-contain rounded-block outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-focus/40 focus-visible:ring-inset [&::-webkit-scrollbar]:hidden",
					!horizontal && "overflow-x-hidden",
				)}
			>
				<ScrollAreaPrimitive.Content
					data-slot="scroll-area-content"
					// Base UI 기본 인라인 `min-width: fit-content`가 긴 제목·경로의 말줄임을 깨고 가로 스크롤을 만들지 않게 막는다.
					style={horizontal ? undefined : { minWidth: 0, width: "100%" }}
					className={cn("flex min-h-full min-w-0 flex-col", layout === "page" && "relative gap-3 px-6 *:first:pt-4")}
				>
					{children}
				</ScrollAreaPrimitive.Content>
			</ScrollAreaPrimitive.Viewport>
			<ScrollAreaPrimitive.Scrollbar
				data-slot="scroll-area-scrollbar"
				orientation="vertical"
				className="z-20 flex w-3.5 touch-none select-none justify-center py-4 pe-1 opacity-0 transition-opacity duration-300 ease-out hover:opacity-100 hover:duration-150 active:opacity-100 data-scrolling:opacity-100 data-scrolling:duration-150"
			>
				<ScrollAreaPrimitive.Thumb
					data-slot="scroll-area-thumb"
					className="w-1.5 rounded-full bg-(--monti-scrollbar) transition-colors hover:bg-(--monti-scrollbar-hover)"
				/>
			</ScrollAreaPrimitive.Scrollbar>
			{horizontal ? (
				<ScrollAreaPrimitive.Scrollbar
					data-slot="scroll-area-scrollbar"
					orientation="horizontal"
					className="z-20 flex h-3.5 touch-none select-none items-center px-4 pb-1 opacity-0 transition-opacity duration-300 ease-out hover:opacity-100 hover:duration-150 active:opacity-100 data-scrolling:opacity-100 data-scrolling:duration-150"
				>
					<ScrollAreaPrimitive.Thumb
						data-slot="scroll-area-thumb"
						className="h-1.5 rounded-full bg-(--monti-scrollbar) transition-colors hover:bg-(--monti-scrollbar-hover)"
					/>
				</ScrollAreaPrimitive.Scrollbar>
			) : null}
			{horizontal ? <ScrollAreaPrimitive.Corner /> : null}
		</ScrollAreaPrimitive.Root>
	);
}
