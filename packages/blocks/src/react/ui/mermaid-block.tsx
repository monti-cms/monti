"use client";

import type { BlockRenderProps } from "@monti-cms/render";
import type { z } from "zod";
import type { mermaid } from "../../blocks";
import type { LabelProps } from "../labels";
import { ProblemCard } from "./problem-card";
import { useMermaid } from "./use-mermaid";

export type MermaidAttrs = z.input<typeof mermaid.attrs>;

/** Mermaid 다이어그램. 본문보다 넓으면 안에서 옆으로 넘겨 본다. */
export function MermaidBlock({ attrs: { source }, labels }: BlockRenderProps<MermaidAttrs> & LabelProps) {
	const { frame, problem } = useMermaid(source, { labels });
	return (
		<>
			<div ref={frame} className="monti-block monti-block-mermaid" />
			{problem === null ? null : <ProblemCard lines={[problem]} />}
		</>
	);
}
