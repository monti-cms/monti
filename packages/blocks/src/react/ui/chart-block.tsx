import type { BlockRenderProps } from "@monti-cms/render";
import type { z } from "zod";
import type { chart } from "../../blocks";
import { chartMessageOf } from "../../chart/messages";
import { cellAt, normalizeChartDsl } from "../../chart/normalize";
import { parseChartDsl } from "../../chart/parse";
import type { NormalizedChartSpec } from "../../chart/types";
import { chartColor } from "../../chart/values";
import { type BlockLabels, type LabelProps, labelOf, lineProblem } from "../labels";
import { ChartLegend } from "./chart-parts";
import { PiePlot, slicesOf } from "./chart-pie";
import { CartesianPlot } from "./chart-plot";
import { ProblemCard } from "./problem-card";

export type ChartAttrs = z.input<typeof chart.attrs>;

interface DrawnChart {
	spec: NormalizedChartSpec;
	/** 원 차트의 행마다 적힌 값의 글. `spec`의 값은 `number`라 큰 수가 반올림돼 있다. */
	written: readonly string[];
}

/** 차트의 글을 읽는다. 틀린 곳은 `2줄: …`처럼 줄마다 적는다. */
export function readChart(source: string, labels?: BlockLabels): { chart?: DrawnChart; problems: string[] } {
	const parsed = parseChartDsl(source);
	const { spec, errors } = normalizeChartDsl(parsed);
	const written = spec?.type === "pie" ? spec.data.map((_, index) => cellAt(parsed, index, spec.valueKey)) : [];
	return {
		chart: spec && { spec, written },
		problems: errors.map((error) =>
			lineProblem(labels, error.line, chartMessageOf(error, labels?.chartErrors?.[error.code])),
		),
	};
}

/** 읽어 낸 차트의 그림과 색 이름표. */
export function ChartFigure({ chart: { spec, written }, labels }: { chart: DrawnChart } & LabelProps) {
	const slices = spec.type === "pie" ? slicesOf(spec, written) : [];
	const names =
		spec.type === "pie"
			? slices
			: spec.series.map(({ key, label, colorToken }) => ({ key, name: label, color: chartColor(colorToken) }));
	const isEmpty = spec.data.length === 0 || (spec.type === "pie" && slices.length === 0);
	return (
		<figure
			className="monti-block monti-block-chart"
			data-type={spec.type}
			aria-label={labelOf(labels, `${spec.type}Chart`)}
		>
			{isEmpty ? (
				<div className="monti-block-chart-empty">{labelOf(labels, "emptyChart")}</div>
			) : (
				<>
					{spec.type === "pie" ? <PiePlot spec={spec} slices={slices} /> : <CartesianPlot spec={spec} />}
					{spec.options.showLegend && names.length > 1 ? <ChartLegend names={names} /> : null}
				</>
			)}
		</figure>
	);
}

/** 막대 · 꺾은선 · 영역 · 원 차트. 글이 비었으면 아무것도 그리지 않는다. */
export function ChartBlock({ attrs: { source }, labels }: BlockRenderProps<ChartAttrs> & LabelProps) {
	if (source.trim() === "") return null;
	const { chart, problems } = readChart(source, labels);
	return chart ? <ChartFigure chart={chart} labels={labels} /> : <ProblemCard lines={problems} />;
}
