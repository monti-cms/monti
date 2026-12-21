import type { Block, Doc } from "../../../data/types.ts";
import type { SourceUnit } from "./translation-model.ts";

// 원문 칸에 그릴 차례(상태를 갖는 원문 블록 사이에 구분선을 읽는 차례대로 끼운다)와, 원문을 그대로 넣을 번역 본문의 자리.

const CONTAINERS: ReadonlySet<string> = new Set(["quote", "bulletList", "orderedList", "checklist", "listItem"]);

/** 원문 칸의 한 줄: 상태를 갖는 원문 블록이거나, 상태 없이 보이기만 하는 구분선. */
export type SourceRow = { id: string; unit: SourceUnit } | { id: string; divider: Block };

/** 본문의 말단 블록과 구분선을 읽는 차례로. */
function leavesInOrder(blocks: readonly Block[]): Block[] {
	return blocks.flatMap((block) => (CONTAINERS.has(block.type) ? leavesInOrder(block.children ?? []) : [block]));
}

/** 구분선마다 바로 뒤에 오는 원문 블록 `id`. 뒤에 아무것도 없으면 없다. */
function dividersBefore(body: Doc | undefined, unitIds: ReadonlySet<string>): Map<string | undefined, Block[]> {
	const before = new Map<string | undefined, Block[]>();
	let waiting: Block[] = [];
	for (const block of leavesInOrder(body?.blocks ?? [])) {
		if (block.type === "divider") waiting.push(block);
		else if (unitIds.has(block.id) && waiting.length > 0) {
			before.set(block.id, waiting);
			waiting = [];
		}
	}
	if (waiting.length > 0) before.set(undefined, waiting);
	return before;
}

/** 서버가 준 원문 블록의 차례를 지키며, 그 사이에 구분선을 본문의 자리대로 끼운다. */
export function sourceRows(body: Doc | undefined, units: readonly SourceUnit[]): SourceRow[] {
	const before = dividersBefore(body, new Set(units.map((unit) => unit.id)));
	const dividers = (key: string | undefined): SourceRow[] =>
		(before.get(key) ?? []).map((divider) => ({ id: divider.id, divider }));
	return [...units.flatMap((unit) => [...dividers(unit.id), { id: unit.id, unit }]), ...dividers(undefined)];
}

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
