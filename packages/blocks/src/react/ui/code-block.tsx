"use client";

import type { BlockRenderProps } from "@monti-cms/render";
import { useMemo } from "react";
import { resolveCodeBlock } from "../../code/notation/resolve";
import type { CodeColors } from "../../code/types";
import type { LabelProps } from "../labels";
import { drawCode } from "./code-figure";
import { useCodeColors } from "./use-code-colors";

export interface CodeBlockProps extends BlockRenderProps<{ language?: string }, string>, LabelProps {
	/** 한 페이지에 문서가 여럿일 때 문서를 가르는 이름. 같은 이름의 `CodeRef`만 이 코드를 찾는다. */
	scope?: string;
}

interface LazyCodeProps extends Pick<CodeBlockProps, "block" | "scope" | "labels"> {
	colors?: CodeColors;
}

/** 브라우저에서 색칠하는 코드 블록. 쓰는 언어만 불러오고, 그동안은 색 없이 보인다. */
export function LazyCode({ block, scope, colors, labels }: LazyCodeProps) {
	const source = useMemo(() => resolveCodeBlock(block), [block]);
	const painted = useCodeColors(source.code, source.language, colors);
	return drawCode(source, { block: block.id, scope }, painted, labels);
}

/** 코드 블록. 하이라이터를 주지 않아도 브라우저에서 스스로 색칠한다. */
export const CodeBlock = ({ block, scope, labels }: CodeBlockProps) => (
	<LazyCode block={block} scope={scope} labels={labels} />
);
