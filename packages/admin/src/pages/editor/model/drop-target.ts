/** 화면에서 블록 하나가 차지하는 세로 자리(px). */
export interface BlockSpan {
	top: number;
	bottom: number;
}

/** 놓일 자리: `index`번째 블록의 앞이나 뒤. */
export interface DropTarget {
	index: number;
	place: "before" | "after";
}

const distance = (y: number, { top, bottom }: BlockSpan) => Math.max(top - y, y - bottom, 0);

/**
 * 포인터 높이에서 끌던 블록이 놓일 자리. 포인터가 지나는 블록(겹쳐 있으면 가장 작은 것), 없으면 가장 가까운 블록의 가운데를 기준으로
 * 앞뒤를 가른다. 끌고 있는 블록 위면 놓을 곳이 없다.
 */
export function computeDropTarget(
	pointerY: number,
	blocks: readonly BlockSpan[],
	draggingIndex: number,
): DropTarget | null {
	const height = ({ top, bottom }: BlockSpan) => bottom - top;
	const [nearest] = blocks
		.map((block, index) => ({ block, index, away: distance(pointerY, block) }))
		.sort((a, b) => a.away - b.away || height(a.block) - height(b.block));
	if (!nearest || nearest.index === draggingIndex) return null;
	const middle = (nearest.block.top + nearest.block.bottom) / 2;
	return { index: nearest.index, place: pointerY < middle ? "before" : "after" };
}
