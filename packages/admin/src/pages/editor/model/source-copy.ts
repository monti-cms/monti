import type { SourceUnit } from "./translation-model.ts";

// 원문을 그대로 넣을 번역 본문의 자리.

/** 원문 블록마다, 원문을 새로 넣을 때 그 뒤에 넣을 번역 블록: 앞선 원문 블록 가운데 가장 가까운 것의 번역 블록. */
export function insertAfter(
	units: readonly SourceUnit[],
	targetOf: (unit: SourceUnit) => string | undefined,
): Map<string, string | undefined> {
	const after = new Map<string, string | undefined>();
	let last: string | undefined;
	for (const unit of units) {
		after.set(unit.id, last);
		last = targetOf(unit) ?? last;
	}
	return after;
}
