import type { BlockContent, DefinitionContent, Literal, Parent, PhrasingContent } from "mdast";
import type { Value } from "../values.ts";

// 쓰기 트리에만 있는 mdast 노드.

/** 그대로 쓰는 원문. */
export interface Verbatim extends Literal {
	type: "verbatim";
}

/** 앞뒤에 태그를 붙이는 인라인(`<u>…</u>`, `<Color>…</Color>`, `:color[…]{…}`). */
export interface Wrapped extends Parent {
	type: "wrapped";
	open: string;
	close: string;
	children: PhrasingContent[];
}

/** 커스텀 블록. */
export interface ComponentBlock extends Parent {
	type: "componentBlock";
	name: string;
	attrs: Value;
	children: (BlockContent | DefinitionContent)[];
}

declare module "mdast" {
	interface RootContentMap {
		verbatim: Verbatim;
		wrapped: Wrapped;
		componentBlock: ComponentBlock;
	}
	interface PhrasingContentMap {
		verbatim: Verbatim;
		wrapped: Wrapped;
	}
	interface BlockContentMap {
		verbatim: Verbatim;
		componentBlock: ComponentBlock;
	}
}
