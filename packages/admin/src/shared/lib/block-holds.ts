import type { BlockDefinition } from "@monti-cms/core";

// 블록이 무엇을 담는지. 번역 상태를 갖는 단위를 core(`bodyUnits`)와 똑같이 고르는 데 쓴다.

type Holds = BlockDefinition["holds"];

/** 내장 블록이 담는 것(core의 내장 정의와 같다). */
const BUILT_IN: Readonly<Record<string, Holds>> = {
	paragraph: "text",
	heading: "text",
	codeBlock: "text",
	footnote: "text",
	bulletList: "blocks",
	orderedList: "blocks",
	checklist: "blocks",
	listItem: "blocks",
	quote: "blocks",
	divider: "nothing",
	image: "nothing",
	file: "nothing",
	table: "nothing",
};

/** 블록 종류가 무엇을 담는지. 등록되지 않은 종류면 `undefined`다. */
export type HoldsOf = (type: string) => Holds | undefined;

/** 내장 블록에 사이트가 등록한 `blocks`를 더해 찾는다. 같은 `type`이면 core처럼 뒤 정의를 쓴다. */
export function holdsIn(blocks: readonly BlockDefinition[] = []): HoldsOf {
	const known = new Map(Object.entries(BUILT_IN));
	for (const { type, holds } of blocks) known.set(type, holds);
	return (type) => known.get(type);
}

interface Nested<B> {
	type: string;
	children?: readonly B[];
}

/** 번역 상태를 갖는 블록들, 읽는 순서로. 컨테이너는 스스로 상태를 갖지 않고 안에 든 블록이 각자 가지며, 구분선은 옮길 글이 없다. */
export function unitsIn<B extends Nested<B>>(blocks: readonly B[], holdsOf: HoldsOf): B[] {
	return blocks.flatMap((block) => {
		if (block.type === "divider") return [];
		return holdsOf(block.type) === "blocks" ? unitsIn(block.children ?? [], holdsOf) : [block];
	});
}
