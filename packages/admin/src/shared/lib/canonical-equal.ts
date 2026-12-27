/** 두 값을 JSON 정규화로 비교한다(키 순서 무관). */
export function canonicalEqual(a: unknown, b: unknown): boolean {
	return stableStringify(a) === stableStringify(b);
}

/** 객체 키를 코드 단위로 정렬해 결정적 문자열로 만든다. `localeCompare`는 NFC와 NFD로 적은 같은 글자를 같다고 해 순서가 남는다. */
function stableStringify(value: unknown): string {
	if (value === undefined) return "undefined";
	if (value === null || typeof value !== "object") return JSON.stringify(value);
	if (value instanceof Date) return JSON.stringify(value.toISOString());
	if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
	const entries = Object.entries(value as Record<string, unknown>)
		.filter(([, item]) => item !== undefined)
		.sort(([ka], [kb]) => (ka < kb ? -1 : ka > kb ? 1 : 0));
	return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}
