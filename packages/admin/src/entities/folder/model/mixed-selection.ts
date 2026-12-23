import type { Folder } from "../../../data/types.ts";

// 목록과 미디어의 표에서 폴더와 항목(글 · 파일)을 함께 고른 것.

/** 고른 것들과, 다음 구간 고르기의 기준(마지막으로 Shift 없이 누른 것). */
export interface RangeSelection {
	selectedIds: Set<string>;
	anchorId: string | null;
}

/**
 * 체크박스 하나를 누른 결과. Shift를 누른 채면 기준부터 누른 것까지(`orderedIds`의 차례, 어느 쪽이든)를 모두 `checked`로 맞추고 기준은 그대로 둔다.
 * 기준이 없거나 지금 보이지 않으면 누른 것만 바꾸고, 그것이 새 기준이 된다. 구간 밖에서 고른 것은 남는다.
 */
export function selectRange(
	orderedIds: readonly string[],
	selectedIds: ReadonlySet<string>,
	anchorId: string | null,
	targetId: string,
	checked: boolean,
	shiftKey: boolean,
): { selectedIds: Set<string>; anchorId: string } {
	const from = shiftKey && anchorId !== null ? orderedIds.indexOf(anchorId) : -1;
	const to = orderedIds.indexOf(targetId);
	const ranged = anchorId !== null && from >= 0 && to >= 0;
	const changed = ranged ? orderedIds.slice(Math.min(from, to), Math.max(from, to) + 1) : [targetId];
	const next = new Set(selectedIds);
	for (const id of changed) {
		if (checked) next.add(id);
		else next.delete(id);
	}
	return { selectedIds: next, anchorId: ranged ? anchorId : targetId };
}

/** 옮길 폴더와 항목. */
export interface MoveRequest {
	folderIds: readonly string[];
	itemIds: readonly string[];
	/** 모두가 지금 들어 있는 폴더(`null`은 최상위). 여러 폴더에 흩어져 있으면(전체 검색 결과) 없다. */
	from: string | null | undefined;
}

export function moveRequest(
	folders: readonly Pick<Folder, "id" | "parent_id">[],
	items: readonly { id: string; folder_id: string | null }[],
): MoveRequest {
	const places = new Set([...folders.map((folder) => folder.parent_id), ...items.map((item) => item.folder_id)]);
	const [from] = places;
	return {
		folderIds: folders.map((folder) => folder.id),
		itemIds: items.map((item) => item.id),
		from: places.size === 1 ? from : undefined,
	};
}
