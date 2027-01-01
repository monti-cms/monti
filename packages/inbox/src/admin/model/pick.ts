// 고른 조각들의 목록.

/** `id`를 맨 뒤에 더하거나, 이미 골랐으면 뺀다. 나머지의 차례는 그대로다. */
export function togglePickedId(ids: readonly string[], id: string): readonly string[] {
	return ids.includes(id) ? ids.filter((picked) => picked !== id) : [...ids, id];
}
