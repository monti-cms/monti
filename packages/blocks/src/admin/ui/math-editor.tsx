"use client";

import { useMemo } from "react";
import { renderMath } from "../../react/ui/katex-nodes";
import { MathBlock, MathFigure } from "../../react/ui/math-block";
import { SourceEditor, type SourceProps, useKept, useSource } from "./source-editor";

function MathSource(props: SourceProps) {
	const source = useSource(props);
	const { nodes, problem } = useMemo(() => renderMath(source.text), [source.text]);
	const drawn = useKept(nodes, source.isOpen);
	return (
		<SourceEditor source={source} name="수식" selected={props.selected} problems={problem ? [problem] : []}>
			{drawn && !source.isBlank ? <MathFigure nodes={drawn} /> : null}
		</SourceEditor>
	);
}

/** 본문에서 LaTeX로 고치는 수식. */
export const MathEditor = (props: SourceProps) =>
	props.readOnly ? <MathBlock {...props} /> : <MathSource {...props} />;
