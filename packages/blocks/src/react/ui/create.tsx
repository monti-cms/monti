import type { MarkRenderProps } from "@monti-cms/render";
import type { ComponentType } from "react";
import type { z } from "zod";
import { resolveCodeBlock } from "../../code/notation/resolve";
import type { CodeColors } from "../../code/types";
import type { codeRef } from "../../marks";
import type { BlockLabels, LabelProps } from "../labels";
import { type CodeBlockProps, LazyCode } from "./code-block";
import { drawCode } from "./code-figure";
import { CodeRef, type CodeRefSource } from "./code-ref";
import { components } from "./registry";

/**
 * 하이라이터를 쥔 코드 블록 컴포넌트를 만든다. 서버에서는 색칠한 HTML을 바로 그리고, 브라우저에서는 불러오지 않은 언어만 더 불러온다. 부를
 * 때마다 새 컴포넌트이므로 모듈에서 한 번만 부른다.
 */
export function createCodeBlock(colors?: CodeColors, scope?: string, labels?: BlockLabels) {
	return function CodeBlock({ block }: CodeBlockProps) {
		if (typeof window !== "undefined") return <LazyCode block={block} scope={scope} colors={colors} labels={labels} />;
		const source = resolveCodeBlock(block);
		return drawCode(source, { block: block.id, scope }, colors?.lines(source.code, source.language), labels);
	};
}

export interface CreateComponentsOptions extends CodeRefSource, LabelProps {
	/** 코드를 색칠할 하이라이터(`codeHighlighter`). 없으면 브라우저에서 색칠한다. */
	code?: CodeColors;
}

/** 하이라이터와 번역본 연결, 문서 이름을 묶은 `components`를 만든다. 모듈에서 한 번만 부른다. */
export function createComponents({ code, blockLinks, scope, labels }: CreateComponentsOptions = {}) {
	const ScopedRef = (props: MarkRenderProps<z.input<typeof codeRef.attrs>>) => (
		<CodeRef {...props} blockLinks={blockLinks} scope={scope} labels={labels} />
	);
	const withLabels = <Props extends object>(Component: ComponentType<Props & LabelProps>): ComponentType<Props> =>
		labels === undefined ? Component : (props: Props) => <Component {...props} labels={labels} />;
	return {
		...components,
		collapsible: withLabels(components.collapsible),
		tabs: withLabels(components.tabs),
		codeExplorer: withLabels(components.codeExplorer),
		codeFold: withLabels(components.codeFold),
		chart: withLabels(components.chart),
		mermaid: withLabels(components.mermaid),
		codeBlock: createCodeBlock(code, scope, labels),
		codeRef: ScopedRef,
	};
}
