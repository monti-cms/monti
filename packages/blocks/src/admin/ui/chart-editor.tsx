"use client";

import { useMemo } from "react";
import { ChartBlock, ChartFigure, readChart } from "../../react/ui/chart-block";
import { SourceEditor, type SourceProps, useKept, useSource } from "./source-editor";

function ChartSource(props: SourceProps) {
	const source = useSource(props);
	const { spec, problems } = useMemo(() => readChart(source.text), [source.text]);
	const drawn = useKept(spec, source.isOpen);
	return (
		<SourceEditor source={source} name="차트" selected={props.selected} problems={problems}>
			{drawn && !source.isBlank ? <ChartFigure spec={drawn} /> : null}
		</SourceEditor>
	);
}

/** 본문에서 소스로 고치는 차트. */
export const ChartEditor = (props: SourceProps) =>
	props.readOnly ? <ChartBlock {...props} /> : <ChartSource {...props} />;
