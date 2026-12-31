import { lineRanges } from "../../code/notation/line-ranges";
import type { CodeRange, CodeToken, Inline, Mark } from "../../code/types";
import { isTextEffect } from "../../code/values";
import type { CodePiece } from "../../react/model/code-view";

// 사이트가 더한 마크가 걸린 코드 조각. 여닫는 글자 효과는 마크 바깥에 두어, 접은 글자를 펼쳐도 마크가 남는다.

/** 한 줄에서 사이트의 마크 하나가 걸린 자리. */
export interface SiteRange extends CodeRange {
	mark: Mark;
}

/** 줄마다의 사이트 마크. */
export const siteRanges = (content: readonly Inline[]): SiteRange[][] =>
	lineRanges(content).map((ranges) =>
		ranges
			.filter(({ name }) => !isTextEffect(name))
			.map(({ name, attrs, from, to }) => ({ from, to, mark: { ...attrs, type: name } })),
	);

/** 색 조각들을 마크의 양 끝에서 자른다. */
export function cutAtMarks(tokens: readonly CodeToken[], ranges: readonly SiteRange[]): CodeToken[] {
	const ends = ranges.flatMap(({ from, to }) => [from, to]);
	let start = 0;
	return tokens.flatMap((token) => {
		const from = start;
		start += token.text.length;
		const cuts = [...new Set(ends)].filter((end) => from < end && end < start).sort((a, b) => a - b);
		return [from, ...cuts].map((cut, index) => ({
			...token,
			text: token.text.slice(cut - from, (cuts[index] ?? start) - from),
		}));
	});
}

const lengthOf = (piece: CodePiece): number =>
	"pieces" in piece ? piece.pieces.reduce((sum, each) => sum + lengthOf(each), 0) : piece.text.length;

const isOpener = (piece: CodePiece) => "mark" in piece && (piece.mark === "codeFold" || piece.mark === "codeTip");

function wrapped(pieces: readonly CodePiece[], range: SiteRange, start: number): CodePiece[] {
	const drawn: CodePiece[] = [];
	let site: CodePiece[] | null = null;
	let at = start;
	for (const piece of pieces) {
		const from = at;
		at += lengthOf(piece);
		if (range.from <= from && at <= range.to && !isOpener(piece)) {
			if (site) site.push(piece);
			else {
				site = [piece];
				drawn.push({ site: range.mark, pieces: site });
			}
		} else {
			site = null;
			drawn.push("pieces" in piece ? { ...piece, pieces: wrapped(piece.pieces, range, from) } : piece);
		}
	}
	return drawn;
}

/** `cutAtMarks`로 자른 한 줄의 조각들을 마크로 감싼다. 먼저 걸린 마크가 바깥이다. */
export const withSiteMarks = (pieces: readonly CodePiece[], ranges: readonly SiteRange[]): CodePiece[] =>
	ranges.reduceRight<CodePiece[]>((inner, range) => wrapped(inner, range, 0), [...pieces]);
