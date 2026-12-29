import { MarkdownSourcePart } from "@monti-cms/ui";
import type { SourceNode } from "../model/source-parts.ts";

/** 나눈 원문을 차례대로 그린다. */
export function SourceNodes({ nodes }: { nodes: readonly SourceNode[] }) {
	return nodes.map((node) =>
		typeof node === "string" ? (
			node
		) : (
			<MarkdownSourcePart key={node.start} kind={node.kind}>
				<SourceNodes nodes={node.children} />
			</MarkdownSourcePart>
		),
	);
}
