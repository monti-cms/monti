import type { BlockRenderProps } from "@monti-cms/render";
import { createElement, type ReactNode } from "react";
import type { z } from "zod";
import type { math } from "../../blocks";
import { renderMath } from "./katex-nodes";

export type MathAttrs = z.input<typeof math.attrs>;

/** 그린 수식의 자리. 본문보다 넓으면 안에서 옆으로 넘겨 본다. */
export function MathFigure({ nodes }: { nodes: ReactNode[] }) {
	return createElement("div", { className: "monti-block monti-block-math" }, ...nodes);
}

/** LaTeX 수식. 비었으면 아무것도 그리지 않고, 그리지 못하면 적힌 글을 그대로 보인다. */
export function MathBlock({ attrs: { source } }: BlockRenderProps<MathAttrs>) {
	if (source.trim() === "") return null;
	const { nodes } = renderMath(source);
	return nodes ? (
		<MathFigure nodes={nodes} />
	) : (
		<pre className="monti-block monti-block-source">
			<code>{source}</code>
		</pre>
	);
}
