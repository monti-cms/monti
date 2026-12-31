"use client";

import { MermaidBlock } from "../../react/ui/mermaid-block";
import { useMermaid } from "../../react/ui/use-mermaid";
import { SourceEditor, type SourceProps, useSource } from "./source-editor";

/** 글이 이만큼(ms) 멎으면 다시 그린다. */
const PAUSE = 300;

function MermaidSource(props: SourceProps) {
	const source = useSource(props);
	const { isOpen, text } = source;
	const { frame, problem } = useMermaid(text, { delay: isOpen ? PAUSE : 0, keep: isOpen });
	return (
		<SourceEditor source={source} name="다이어그램" selected={props.selected} problems={problem ? [problem] : []}>
			<div ref={frame} className="monti-block monti-block-mermaid" />
		</SourceEditor>
	);
}

/** 본문에서 소스로 고치는 다이어그램. */
export const MermaidEditor = (props: SourceProps) =>
	props.readOnly ? <MermaidBlock {...props} /> : <MermaidSource {...props} />;
