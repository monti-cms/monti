// 원문 칸과 번역 칸의 연결된 블록끼리 상단 높이를 맞추는 순수 계산.
// DOM 측정과 적용은 `use-row-align.ts`가 맡고, 여기서는 LIS 단조 정렬과 2px 그리드 반올림을 계산한다.

export const TITLE_ALIGN_KEY = "__title__";

export interface RowBox {
	key: string;
	/** 정렬 여백을 더하기 전, 칸 맨 위에서부터의 세로 위치(px). */
	top: number;
}

export interface RowOffsets {
	/** 원문 쪽 각 블록에 더할 위 여백(px). 2px 배수이며 0이면 들어 있지 않다. */
	source: Map<string, number>;
	/** 번역 쪽 각 블록에 더할 위 여백(px). 2px 배수이며 0이면 들어 있지 않다. */
	target: Map<string, number>;
}

/** 2px 배수 그리드에 맞춰 여백을 반올림한다. */
const snap2 = (px: number) => Math.round(px / 2) * 2;

/** 저장된 행 맞춤 설정을 읽는다. 기본은 켜짐(`true`)이고, `"false"`일 때만 끈다. */
export function parseSourceAligned(raw: string | null): boolean {
	return raw !== "false";
}

interface LinkedPair {
	source: RowBox;
	target: RowBox;
	targetIndex: number;
}

/**
 * 연결된 쌍 가운데 번역 인덱스(`targetIndex`)가 순증가하는 가장 긴 부분열을 고른다.
 * 블록 하나만 맨 뒤로 옮겨도 그 하나만 건너뛰고 나머지 블록은 전부 정렬된다.
 */
function longestIncreasingPairs(pairs: readonly LinkedPair[]): LinkedPair[] {
	const count = pairs.length;
	if (count <= 1) return [...pairs];
	const dp = new Array<number>(count).fill(1);
	const prev = new Array<number>(count).fill(-1);
	let bestEnd = 0;

	for (let i = 0; i < count; i++) {
		const current = pairs[i] as LinkedPair;
		for (let j = 0; j < i; j++) {
			const before = pairs[j] as LinkedPair;
			if (before.targetIndex < current.targetIndex && (dp[j] ?? 0) + 1 > (dp[i] ?? 0)) {
				dp[i] = (dp[j] ?? 0) + 1;
				prev[i] = j;
			}
		}
		if ((dp[i] ?? 0) > (dp[bestEnd] ?? 0)) bestEnd = i;
	}

	const kept: LinkedPair[] = [];
	for (let at = bestEnd; at !== -1; at = prev[at] ?? -1) {
		const pair = pairs[at];
		if (pair) kept.push(pair);
	}
	kept.reverse();
	return kept;
}

/**
 * 원문과 번역의 연결된 블록 쌍을 위에서 아래로 맞추는 추가 위 여백(`margin-top`)을 구한다.
 * - 한쪽에만 있는 블록(미확인 · 제외 · 번역 추가 문단)은 그대로 두고, 다음 연결 쌍에서 짧은 쪽을 아래로 민다.
 * - 순서가 바뀐 블록은 LIS로 최소한의 블록만 건너뛰어 겹침 없이 나머지 전체를 맞춘다.
 * - 2px 그리드 반올림을 누적 합에 반영해 아래로 갈수록 반올림 오차가 쌓이지 않는다.
 */
export function computeRowOffsets(
	source: readonly RowBox[],
	target: readonly RowBox[],
	links: ReadonlyMap<string, string>,
): RowOffsets {
	const sourceOffsets = new Map<string, number>();
	const targetOffsets = new Map<string, number>();
	const targetByKey = new Map<string, { box: RowBox; index: number }>();
	for (let index = 0; index < target.length; index++) {
		const box = target[index];
		if (box && !targetByKey.has(box.key)) targetByKey.set(box.key, { box, index });
	}

	const pairs: LinkedPair[] = [];
	for (const s of source) {
		const linkedKey = links.get(s.key);
		if (linkedKey === undefined) continue;
		const found = targetByKey.get(linkedKey);
		if (!found) continue;
		pairs.push({ source: s, target: found.box, targetIndex: found.index });
	}

	const ordered = longestIncreasingPairs(pairs);
	let sourceShift = 0;
	let targetShift = 0;

	for (const { source: s, target: t } of ordered) {
		const diff = s.top + sourceShift - (t.top + targetShift);
		// 2px 그리드에서 1px 이하 차이는 이미 가장 가까운 격자점이므로 넘긴다.
		if (diff > 1) {
			const extra = snap2(diff);
			if (extra > 0) {
				targetOffsets.set(t.key, extra);
				targetShift += extra;
			}
		} else if (diff < -1) {
			const extra = snap2(-diff);
			if (extra > 0) {
				sourceOffsets.set(s.key, extra);
				sourceShift += extra;
			}
		}
	}

	return { source: sourceOffsets, target: targetOffsets };
}
