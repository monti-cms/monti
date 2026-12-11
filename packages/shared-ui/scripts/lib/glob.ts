// node 내장만으로 쓰는 작은 glob 매처: `**`, `*`, `?`, `{a,b}`.

function expandBraces(pattern: string): string[] {
	const open = pattern.indexOf("{");
	if (open === -1) return [pattern];
	let depth = 0;
	const cuts: number[] = [];
	for (let i = open; i < pattern.length; i++) {
		const ch = pattern[i];
		if (ch === "{") depth++;
		else if (ch === "}") depth--;
		else if (ch === "," && depth === 1) cuts.push(i);
		if (depth === 0) {
			const bounds = [open, ...cuts, i];
			const head = pattern.slice(0, open);
			const tail = expandBraces(pattern.slice(i + 1));
			const options = bounds.slice(0, -1).map((start, n) => pattern.slice(start + 1, bounds[n + 1]));
			return options.flatMap((option) => expandBraces(option)).flatMap((o) => tail.map((t) => head + o + t));
		}
	}
	return [pattern];
}

function singleToSource(pattern: string): string {
	let source = "";
	for (let i = 0; i < pattern.length; i++) {
		const ch = pattern.charAt(i);
		if (ch === "*" && pattern[i + 1] === "*") {
			const withSlash = pattern[i + 2] === "/";
			source += withSlash ? "(?:.*/)?" : ".*";
			i += withSlash ? 2 : 1;
		} else if (ch === "*") source += "[^/]*";
		else if (ch === "?") source += "[^/]";
		else source += ch.replace(/[.+^$()|[\]\\]/g, "\\$&");
	}
	return source;
}

/** `/` 구분의 상대 경로가 glob 중 하나에 맞는지 가려내는 함수를 만든다. */
export function globMatcher(patterns: readonly string[]): (path: string) => boolean {
	const sources = patterns.flatMap(expandBraces).map(singleToSource);
	const regexp = new RegExp(`^(?:${sources.join("|")})$`);
	return (path) => regexp.test(path);
}
