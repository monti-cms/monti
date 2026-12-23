import { useVirtualizer } from "@tanstack/react-virtual";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";

export interface VirtualWindowInput {
	/** 줄의 수. */
	count: number;
	/** 한 줄이 차지하는 높이(px). 줄 사이 간격까지 든다. */
	rowPx: number;
	/** 화면 위아래로 더 그려 둘 줄의 수. */
	overscan: number;
	/** 스크롤 칸의 높이를 아직 모를 때 앞에서부터 그릴 줄의 수. */
	fallback: number;
	/** 스크롤 칸. 생기는 중이거나 없으면 `null`이나 `undefined`다. */
	viewport: HTMLElement | null | undefined;
	/** 첫 줄이 서는 자리. 위쪽 빈칸까지 담은 요소다. */
	anchor: RefObject<HTMLElement | null>;
}

export interface VirtualWindow {
	/** 그릴 줄 `[start, end)`. */
	start: number;
	end: number;
	/** 그리지 않은 위 · 아래 줄들의 높이 합(px). */
	before: number;
	after: number;
}

/** 스크롤 칸의 내용 맨 위에서 `anchor`까지의 거리. 위에 선 것(필터 칩 · 폴더 선반)의 높이가 바뀌면 다시 잰다. */
function useOffsetInside(viewport: HTMLElement | null | undefined, anchor: RefObject<HTMLElement | null>): number {
	const [offset, setOffset] = useState(0);
	useLayoutEffect(() => {
		if (!viewport) return;
		const measure = () => {
			if (!anchor.current) return;
			const top = anchor.current.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
			setOffset(Math.round(top + viewport.scrollTop));
		};
		measure();
		const observer = new ResizeObserver(measure);
		for (const box of [viewport, viewport.firstElementChild]) if (box) observer.observe(box);
		return () => observer.disconnect();
	}, [viewport, anchor]);
	return offset;
}

/**
 * 높이가 같은 줄들 가운데 지금 그릴 줄. 화면에 드는 줄과 위아래 `overscan`줄만 그리고, 나머지는 높이로만 남겨 스크롤 길이를 처음부터 지킨다.
 * 스크롤 칸이 없거나 높이가 0이면 앞의 `fallback`줄을 그린다.
 */
export function useVirtualWindow({
	count,
	rowPx,
	overscan,
	fallback,
	viewport,
	anchor,
}: VirtualWindowInput): VirtualWindow {
	const scrollMargin = useOffsetInside(viewport, anchor);
	const virtualizer = useVirtualizer({
		count,
		overscan,
		scrollMargin,
		estimateSize: () => rowPx,
		getScrollElement: () => viewport ?? null,
		initialRect: { width: 0, height: viewport?.clientHeight ?? 0 },
		// 스크롤 자리는 `ScopeScroll`과 브라우저만 옮긴다.
		scrollToFn: () => {},
	});
	const measuredPx = useRef(rowPx);
	useLayoutEffect(() => {
		if (measuredPx.current === rowPx) return;
		measuredPx.current = rowPx;
		virtualizer.measure();
	}, [rowPx, virtualizer]);

	const rows = virtualizer.getVirtualItems();
	if (count <= 0) return { start: 0, end: 0, before: 0, after: 0 };
	if (rows.length === 0) {
		if (viewport && viewport.clientHeight > 0) {
			return { start: 0, end: 0, before: count * rowPx, after: 0 };
		}
		const end = Math.min(count, fallback);
		return { start: 0, end, before: 0, after: (count - end) * rowPx };
	}
	const start = rows[0].index;
	const end = Math.min(count, (rows.at(-1)?.index ?? start) + 1);
	return { start, end, before: start * rowPx, after: (count - end) * rowPx };
}
