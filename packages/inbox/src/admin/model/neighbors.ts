export interface Neighbors {
	/** 1부터 세는 자리. */
	position: number;
	total: number;
	previous?: string;
	next?: string;
}

/** 목록에서 지금 조각의 자리와 앞뒤 조각. 목록에 없거나 넘길 다른 조각이 없으면 `undefined`다. */
export function neighborsOf(ids: readonly string[], id: string): Neighbors | undefined {
	const index = ids.indexOf(id);
	if (index < 0 || ids.length < 2) return undefined;
	return { position: index + 1, total: ids.length, previous: ids[index - 1], next: ids[index + 1] };
}
