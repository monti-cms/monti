// 표 열 너비의 저장 값은 창 폭과 상관없는 비중(weight)이다. 끌기는 이웃한 두 열의 비중만 바꾸고 두 비중의 합을 지킨다.

/** 한 열의 비중이 내려갈 수 있는 바닥. 설정 저장 범위(5~10000)의 아래 끝과 같다. */
const MIN_WEIGHT = 5;

/** 끌기를 시작할 때의 두 열 상태. */
export interface PairStart {
	/** 끌기 시작 때의 비중(포인터는 누를 때 한 번, 키보드는 키마다). */
	weights: Readonly<Record<string, number>>;
	/** 끌기 시작 때 그려진 왼쪽·오른쪽 열의 폭(px). */
	leftPx: number;
	rightPx: number;
	/** 열마다 다른 최소 폭(px). */
	leftMin: number;
	rightMin: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * 경계선을 `deltaPx`만큼 끈 뒤의 비중. 비중은 그려진 비율이 아니라 끈 거리에 비례해 바뀌므로,
 * 최소 폭에 걸린 열을 끌어도 두 열 밖의 비중과 비중 합계는 그대로다.
 */
export function resizePair(
	start: PairStart,
	left: string,
	right: string,
	deltaPx: number,
): Readonly<Record<string, number>> {
	const pairPx = start.leftPx + start.rightPx;
	if (pairPx < start.leftMin + start.rightMin) return start.weights;
	const newLeftPx = clamp(start.leftPx + deltaPx, start.leftMin, pairPx - start.rightMin);
	const movedPx = newLeftPx - start.leftPx;
	if (movedPx === 0) return start.weights;
	const leftWeight = start.weights[left] ?? 0;
	const pairWeight = leftWeight + (start.weights[right] ?? 0);
	const nextLeft = clamp(leftWeight + (movedPx * pairWeight) / pairPx, MIN_WEIGHT, pairWeight - MIN_WEIGHT);
	return { ...start.weights, [left]: nextLeft, [right]: pairWeight - nextLeft };
}
