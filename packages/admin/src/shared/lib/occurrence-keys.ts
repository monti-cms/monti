/** 글 줄마다 React key를 붙인다. 같은 글이 여러 번 나올 수 있어, key는 글과 그 글이 몇 번째로 나왔는지로 정한다. */
export function withOccurrenceKeys(lines: readonly string[]): { key: string; line: string }[] {
	const seen = new Map<string, number>();
	return lines.map((line) => {
		const nth = seen.get(line) ?? 0;
		seen.set(line, nth + 1);
		return { key: `${nth}:${line}`, line };
	});
}
