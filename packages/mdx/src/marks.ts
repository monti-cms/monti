import type { Block } from "@monti-cms/core";

export type Inline = NonNullable<Block["content"]>[number];
export type Mark = NonNullable<Extract<Inline, { type: "text" }>["marks"]>[number];

/** 내장 마크를 늘어놓는 순서. */
const BUILT_IN = ["bold", "italic", "underline", "strike", "code", "sup", "sub", "link"];

const rankOf = ({ type }: Mark): number => (BUILT_IN.includes(type) ? BUILT_IN.indexOf(type) : BUILT_IN.length);

/** 내장 마크를 정한 순서로, 커스텀 마크를 그 뒤에 이름순으로 둔다. */
export function compareMarks(a: Mark, b: Mark): number {
	if (rankOf(a) !== rankOf(b)) return rankOf(a) - rankOf(b);
	return a.type < b.type ? -1 : Number(a.type > b.type);
}
