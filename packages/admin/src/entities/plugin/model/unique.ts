// 이름이나 키가 겹치면 먼저 온 것만 남긴다.

/** `keyOf`가 같은 항목 가운데 먼저 온 것만 차례대로 남긴다. */
export function firstOfEach<T>(items: readonly T[], keyOf: (item: T) => string): T[] {
	const seen = new Set<string>();
	return items.filter((item) => {
		const key = keyOf(item);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
