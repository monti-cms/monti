// 원문 칸과 번역 칸의 연결된 블록끼리 상단 높이를 맞추는 순수 계산.
// DOM 측정과 적용은 `use-row-align.ts`가 맡고, 여기서는 단조 정렬 규칙만 계산한다.

export const TITLE_ALIGN_KEY = "__title__";

export interface RowBox {
	key: string;
	/** 정렬 여백을 더하기 전, 칸 맨 위에서부터의 세로 위치(px). */
	top: number;
}

export interface RowOffsets {
	/** 원문 쪽 각 블록에 더할 위 여백(px). 0이면 들어 있지 않다. */
	source: Map<string, number>;
	/** 번역 쪽 각 블록에 더할 위 여백(px). 0이면 들어 있지 않다. */
	target: Map<string, number>;
}

/** 1px 미만 차이는 서브픽셀 반올림 흔들림을 막기 위해 무시한다. */
const EPSILON = 1;

/** 저장된 행 맞춤 설정을 읽는다. 기본은 켜짐(`true`)이고, `"false"`일 때만 끈다. */
export function parseSourceAligned(raw: string | null): boolean {
	return raw !== "false";
}

/**
 * 원문과 번역의 연결된 블록 쌍을 위에서 아래로 맞추는 추가 위 여백(`margin-top`)을 구한다.
 * - 한쪽에만 있는 블록(미확인 · 제외 · 번역 추가 문단)은 그대로 두고, 다음 연결 쌍에서 짧은 쪽을 아래로 민다.
 * - 번역에서 블록 순서가 뒤집힌 쌍은 겹침을 막기 위해 건너뛰고(단조 증가), 순서가 맞는 다음 쌍부터 다시 맞춘다.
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

	let sourceShift = 0;
	let targetShift = 0;
	let lastTargetIndex = -1;

	for (const s of source) {
		const linkedKey = links.get(s.key);
		if (linkedKey === undefined) continue;
		const found = targetByKey.get(linkedKey);
		if (!found || found.index <= lastTargetIndex) continue;

		const diff = s.top + sourceShift - (found.box.top + targetShift);
		if (diff >= EPSILON) {
			const extra = Math.round(diff);
			targetOffsets.set(found.box.key, extra);
			targetShift += extra;
		} else if (diff <= -EPSILON) {
			const extra = Math.round(-diff);
			sourceOffsets.set(s.key, extra);
			sourceShift += extra;
		}
		lastTargetIndex = found.index;
	}

	return { source: sourceOffsets, target: targetOffsets };
}
