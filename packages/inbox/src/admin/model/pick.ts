// 고른 조각들의 차례. 고른 순서가 초안으로 합치는 순서다.

/** `id`를 맨 뒤에 더하거나, 이미 골랐으면 뺀다. 나머지의 차례는 그대로다. */
export function togglePickedId(ids: readonly string[], id: string): readonly string[] {
	return ids.includes(id) ? ids.filter((picked) => picked !== id) : [...ids, id];
}

/** `from`번째를 `to`번째로 옮긴다. 옮길 수 없으면 받은 배열을 그대로 돌려준다. */
export function reorderPickedIds(ids: readonly string[], from: number, to: number): readonly string[] {
	const moved = ids[from];
	if (moved === undefined || ids[to] === undefined || from === to) return ids;
	return ids.toSpliced(from, 1).toSpliced(to, 0, moved);
}
