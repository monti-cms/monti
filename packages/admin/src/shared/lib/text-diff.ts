// 두 글의 낱말 비교. 확인했던 원문과 지금 원문, 발행 이력과 지금 작업본의 달라진 곳을 보인다.

interface DiffPart {
	text: string;
	change?: "added" | "removed";
}

/** 낱말끼리 견주는 표의 칸 수 상한. 넘으면 다른 가운데를 통째로 바뀐 것으로 본다. */
const MAX_CELLS = 250_000;

const tokensOf = (text: string) => text.match(/\s+|\S+/g) ?? [];

/** `a[i:]`와 `b[j:]`에 함께 있는 낱말의 가장 긴 개수를 담은 표. */
function commonLengths(a: readonly string[], b: readonly string[]): number[][] {
	const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			const row = table[i] as number[];
			const below = table[i + 1] as number[];
			row[j] = a[i] === b[j] ? (below[j + 1] ?? 0) + 1 : Math.max(below[j] ?? 0, row[j + 1] ?? 0);
		}
	}
	return table;
}

/** 이웃한 같은 종류의 조각을 하나로 잇고, 빈 조각은 뺀다. */
function merged(parts: readonly DiffPart[]): DiffPart[] {
	const out: DiffPart[] = [];
	for (const part of parts) {
		const last = out.at(-1);
		if (part.text === "") continue;
		if (last && last.change === part.change) last.text += part.text;
		else out.push({ ...part });
	}
	return out;
}

function changedMiddle(a: readonly string[], b: readonly string[]): DiffPart[] {
	if (a.length * b.length > MAX_CELLS) {
		return [
			{ text: a.join(""), change: "removed" },
			{ text: b.join(""), change: "added" },
		];
	}
	const table = commonLengths(a, b);
	const commonFrom = (i: number, j: number) => (table[i] as number[])[j] ?? 0;
	const parts: DiffPart[] = [];
	let i = 0;
	let j = 0;
	while (i < a.length || j < b.length) {
		const [was, now] = [a[i], b[j]];
		if (was !== undefined && was === now) {
			parts.push({ text: was });
			i++;
			j++;
		} else if (was !== undefined && commonFrom(i + 1, j) >= commonFrom(i, j + 1)) {
			parts.push({ text: was, change: "removed" });
			i++;
		} else {
			parts.push({ text: now as string, change: "added" });
			j++;
		}
	}
	return parts;
}

const visibleLength = (text: string) => text.replace(/\s+/g, "").length;

/** 공통으로 남은 글자(공백 제외)가 짧은 쪽의 30% 미만이면 문장이 통째로 바뀐 것으로 본다. */
const REWRITE_THRESHOLD = 0.3;

/** `before`에서 `after`로 바뀐 곳을 낱말 단위로 나눈 조각들. */
export function diffWords(before: string, after: string): DiffPart[] {
	const [a, b] = [tokensOf(before), tokensOf(after)];
	const shorter = Math.min(a.length, b.length);
	let start = 0;
	while (start < shorter && a[start] === b[start]) start++;
	let end = 0;
	while (end < shorter - start && a.at(-1 - end) === b.at(-1 - end)) end++;
	const parts = merged([
		{ text: a.slice(0, start).join("") },
		...changedMiddle(a.slice(start, a.length - end), b.slice(start, b.length - end)),
		{ text: a.slice(a.length - end).join("") },
	]);
	const minVisible = Math.min(visibleLength(before), visibleLength(after));
	if (minVisible > 0) {
		const kept = parts.reduce((sum, part) => (part.change ? sum : sum + visibleLength(part.text)), 0);
		if (kept / minVisible < REWRITE_THRESHOLD) {
			return [{ text: before, change: "removed" }, { text: " " }, { text: after, change: "added" }];
		}
	}
	return parts;
}
