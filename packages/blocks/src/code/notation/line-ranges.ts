import type { Inline, Mark, TextEffectRange } from "../types";

const sameEffect = (range: TextEffectRange, { type, ...attrs }: Mark) =>
	range.name === type && JSON.stringify(range.attrs) === JSON.stringify(attrs);

/**
 * 한 조각의 마크를 줄의 범위들에 더한다. 바로 앞에서 끝난 같은 효과는 늘여 잇되, 범위의 차례가 마크의 차례와 같게 남을 때만 잇는다.
 */
function addMarks(ranges: TextEffectRange[], marks: readonly Mark[], from: number, to: number): void {
	let last = -1;
	for (const mark of marks) {
		const found = ranges.findIndex((range, index) => index > last && range.to === from && sameEffect(range, mark));
		if (found === -1) {
			const { type: name, ...attrs } = mark;
			last = ranges.push({ name, from, to, attrs }) - 1;
		} else {
			ranges[found].to = to;
			last = found;
		}
	}
}

/** 줄마다의 글자 효과. 자리는 줄 안에서 세고, 줄 끝을 넘는 효과는 줄바꿈까지 걸친다. */
export function lineRanges(content: readonly Inline[]): TextEffectRange[][] {
	const byLine: TextEffectRange[][] = [[]];
	let at = 0;
	for (const part of content) {
		if (part.type === "footnoteRef") continue;
		const segments = part.type === "text" ? part.text.split("\n") : ["", ""];
		const marks = part.type === "text" ? (part.marks ?? []) : [];
		for (const [index, segment] of segments.entries()) {
			if (index > 0) {
				byLine.push([]);
				at = 0;
			}
			const to = at + segment.length + (index < segments.length - 1 ? 1 : 0);
			if (to > at) addMarks(byLine[byLine.length - 1], marks, at, to);
			at = to;
		}
	}
	return byLine;
}
