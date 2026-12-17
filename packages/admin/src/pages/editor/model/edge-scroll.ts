/** 스크롤되는 가장자리 구간의 높이(px). 낮은 화면에서는 화면 높이의 1/4까지로 줄인다. */
const EDGE = 72;
/** 가장자리 끝에서의 속도(px/초). */
const MAX_SPEED = 900;

/**
 * 끄는 포인터의 높이에서 스크롤할 속도(px/초). 위로는 음수, 아래로는 양수이고 가장자리 구간 밖이면 0이다. 가장자리를 벗어나면 최대
 * 속도다. `startY`에서 움직인 방향으로만 스크롤해, 가장자리에 있는 블록을 잡자마자 밀려나지 않는다.
 */
export function edgeScrollSpeed(
	pointerY: number,
	{ top, bottom }: { top: number; bottom: number },
	startY: number,
): number {
	const edge = Math.min(EDGE, (bottom - top) / 4);
	const up = pointerY < startY ? top + edge - pointerY : 0;
	const down = pointerY > startY ? pointerY - (bottom - edge) : 0;
	const depth = Math.max(up, down, 0);
	if (depth === 0) return 0;
	return Math.sign(pointerY - startY) * Math.min(depth / edge, 1) * MAX_SPEED;
}
