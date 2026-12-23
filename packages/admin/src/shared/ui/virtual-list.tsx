import { TableBody, TableSpacerRow, useScrollViewport, VirtualRows } from "@monti-cms/ui";
import { type ComponentType, type ReactNode, type Ref, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { useVirtualWindow } from "../lib/use-virtual-window.ts";

// 긴 표와 격자의 가상 스크롤: 화면 언저리의 줄만 그린다.

/** 표 한 줄의 높이. */
const TABLE_ROW_PX = 40;

/** 화면 언저리의 줄만 그리는 표의 몸(글 목록 · 미디어 공용). */
export function VirtualTableBody<Row>({
	rows,
	colSpan,
	busy,
	children,
}: {
	rows: readonly Row[];
	/** 표의 열 수. */
	colSpan: number;
	/** 조회를 바꾸는 동안은 흐리고 누를 수 없다. */
	busy: boolean;
	/** 줄 하나를 그린다. `key`를 단다. */
	children: (row: Row) => ReactNode;
}) {
	const body = useRef<HTMLTableSectionElement>(null);
	const { start, end, before, after } = useVirtualWindow({
		count: rows.length,
		rowPx: TABLE_ROW_PX,
		overscan: 12,
		fallback: 60,
		viewport: useScrollViewport(),
		anchor: body,
	});
	return (
		<TableBody ref={body} aria-busy={busy || undefined} inert={busy || undefined}>
			<TableSpacerRow height={before} colSpan={colSpan} />
			{rows.slice(start, end).map(children)}
			<TableSpacerRow height={after} colSpan={colSpan} />
		</TableBody>
	);
}

/** 격자의 열 수와 한 줄의 높이(간격 포함). 열 수는 CSS가 실제로 나눈 것을 읽어 늘 화면과 같다. 재기 전에는 네 열로 본다. */
function useGridTracks(grid: RefObject<HTMLElement | null>, assumedRowPx: number) {
	const [tracks, setTracks] = useState({ columns: 4, rowPx: assumedRowPx });
	useLayoutEffect(() => {
		const element = grid.current;
		if (!element) return;
		const measure = () => {
			const style = getComputedStyle(element);
			const tile = element.firstElementChild?.getBoundingClientRect().height;
			if (!tile || element.clientWidth === 0) return;
			const columns = style.gridTemplateColumns.split(" ").length;
			const rowPx = tile + Number.parseFloat(style.rowGap);
			setTracks((prev) => (prev.columns === columns && prev.rowPx === rowPx ? prev : { columns, rowPx }));
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [grid]);
	return tracks;
}

/** 화면 언저리의 줄만 그리는 타일 격자(글 시트 · 미디어 그리드 · 피커 · 긴 폴더 선반 공용). */
export function VirtualTiles<Item>({
	items,
	grid: Grid,
	rowPx: assumedRowPx,
	overscan,
	viewport,
	children,
}: {
	items: readonly Item[];
	/** 격자(`TileGrid` · 폴더 선반). */
	grid: ComponentType<{ ref?: Ref<HTMLDivElement>; children: ReactNode }>;
	/** 재기 전에 어림하는 한 줄의 높이(간격 포함). */
	rowPx: number;
	/** 화면 위아래로 더 그려 둘 줄의 수. */
	overscan: number;
	/** 스크롤 칸. 주지 않으면 가장 가까운 `ScrollArea`다. 대화창 안에서는 창의 몸을 준다. */
	viewport?: HTMLElement | null;
	/** 타일 하나를 그린다. `key`를 단다. */
	children: (item: Item) => ReactNode;
}) {
	const frame = useRef<HTMLDivElement>(null);
	const grid = useRef<HTMLDivElement>(null);
	const page = useScrollViewport();
	const { columns, rowPx } = useGridTracks(grid, assumedRowPx);
	const { start, end, before, after } = useVirtualWindow({
		count: Math.ceil(items.length / columns),
		rowPx,
		overscan,
		fallback: 15,
		viewport: viewport === undefined ? page : viewport,
		anchor: frame,
	});
	return (
		<VirtualRows ref={frame} before={before} after={after}>
			<Grid ref={grid}>{items.slice(start * columns, end * columns).map(children)}</Grid>
		</VirtualRows>
	);
}
