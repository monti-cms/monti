import type { BlockRenderProps } from "@monti-cms/render";
import type { z } from "zod";
import type { chart } from "../../blocks";
import { chartErrorMessage } from "../../chart/messages";
import { cellAt, normalizeChartDsl } from "../../chart/normalize";
import { parseChartDsl } from "../../chart/parse";
import type { NormalizedChartSpec } from "../../chart/types";
import { chartColor } from "../../chart/values";
import { ChartLegend } from "./chart-parts";
import { PiePlot, slicesOf } from "./chart-pie";
import { CartesianPlot } from "./chart-plot";
import { ProblemCard } from "./problem-card";

export type ChartAttrs = z.input<typeof chart.attrs>;

const NAMES = { bar: "막대 차트", line: "꺾은선 차트", area: "영역 차트", pie: "원 차트" };

interface DrawnChart {
	spec: NormalizedChartSpec;
	/** 원 차트의 행마다 적힌 값의 글. `spec`의 값은 `number`라 큰 수가 반올림돼 있다. */
	written: readonly string[];
}

/** 차트의 글을 읽는다. 틀린 곳은 `2줄: …`처럼 줄마다 적는다. */
export function readChart(source: string): { chart?: DrawnChart; problems: string[] } {
	const parsed = parseChartDsl(source);
	const { spec, errors } = normalizeChartDsl(parsed);
	const written = spec?.type === "pie" ? spec.data.map((_, index) => cellAt(parsed, index, spec.valueKey)) : [];
	return {
		chart: spec && { spec, written },
		problems: errors.map((error) => `${error.line}줄: ${chartErrorMessage(error)}`),
	};
}

/** 읽어 낸 차트의 그림과 색 이름표. */
export function ChartFigure({ chart: { spec, written } }: { chart: DrawnChart }) {
	const slices = spec.type === "pie" ? slicesOf(spec, written) : [];
	const names =
		spec.type === "pie"
			? slices
			: spec.series.map(({ key, label, colorToken }) => ({ key, name: label, color: chartColor(colorToken) }));
	const isEmpty = spec.data.length === 0 || (spec.type === "pie" && slices.length === 0);
	return (
		<figure className="monti-block monti-block-chart" data-type={spec.type} aria-label={NAMES[spec.type]}>
			{isEmpty ? (
				<div className="monti-block-chart-empty">표시할 데이터가 없어요</div>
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
export function ChartBlock({ attrs: { source } }: BlockRenderProps<ChartAttrs>) {
	if (source.trim() === "") return null;
	const { chart, problems } = readChart(source);
	return chart ? <ChartFigure chart={chart} /> : <ProblemCard lines={problems} />;
}
