import type { BlockRenderProps } from "@monti-cms/render";
import type { ReactNode } from "react";

/** 코드 블록들을 차례로 보인다. */
export function CodeExplorer({ children }: { children?: ReactNode }) {
	return <div className="monti-block">{children}</div>;
}

/** 적힌 글을 그대로 보인다. */
function Source({ attrs }: Pick<BlockRenderProps<{ source: string }>, "attrs">) {
	return (
		<pre className="monti-block monti-block-source">
			<code>{attrs.source}</code>
		</pre>
	);
}

/** LaTeX 수식의 원문. */
export const MathBlock = (props: BlockRenderProps<{ source: string }>) => <Source {...props} />;

/** Mermaid 다이어그램의 원문. */
export const MermaidBlock = (props: BlockRenderProps<{ source: string }>) => <Source {...props} />;

/** 차트의 원문. */
export const ChartBlock = (props: BlockRenderProps<{ source: string }>) => <Source {...props} />;
