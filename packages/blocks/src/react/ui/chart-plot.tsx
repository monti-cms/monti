"use client";

import { useRef } from "react";
import type { CartesianChartSpec } from "../../chart/types";
import { chartColor } from "../../chart/values";
import { type ChartSpot, ChartSpots, useWidth } from "./chart-parts";
import {
	fitText,
	formatNumber,
	largestOf,
	numberIn,
	point,
	textIn,
	textWidth,
	type ValueScale,
	valueScale,
	valuesOf,
} from "./chart-scale";

const HEIGHT = 280;
/** 그림의 위 끝(값 글자의 자리)과 아래 끝(가로축 이름의 자리). */
const TOP = 24;
const BOTTOM = HEIGHT - 28;

interface Plot {
	spec: CartesianChartSpec;
	scale: ValueScale;
	left: number;
	right: number;
	/** 행 하나가 차지하는 폭. */
	band: number;
	x: (row: number) => number;
	y: (value: number) => number;
	/** 0의 자리. 범위가 0을 담지 않으면 가까운 끝이다. */
	base: number;
}

function plotOf(spec: CartesianChartSpec, width: number): Plot {
	const scale = valueScale(valuesOf(spec), spec.options.yRange);
	const left = spec.options.hideYAxis ? 0 : Math.max(...scale.ticks.map(({ text }) => textWidth(text))) + 8;
	const band = Math.max(1, width - left) / spec.data.length;
	const y = (value: number) => BOTTOM - scale.at(value) * (BOTTOM - TOP);
	return {
		spec,
		scale,
		left,
		right: Math.max(left, width),
		band,
		x: (row) => left + band * (row + 0.5),
		y,
		base: y(0),
	};
}

/** 가로 눈금선, 세로축의 숫자, 기준선, 가로축의 이름. */
function Axes({ plot: { spec, scale, left, right, band, x, y, base } }: { plot: Plot }) {
	const { hideGrid, hideYAxis } = spec.options;
	const names = spec.data.map((row) => textIn(row, spec.xKey));
	/** 이름이 겹치지 않게 몇 행에 하나씩 적을지. */
	const every = Math.ceil((Math.min(96, largestOf(names.map(textWidth))) + 8) / Math.max(1, band));
	return (
		<>
			{scale.ticks.map(({ value, text }) => (
				<g key={value}>
					{hideGrid || y(value) === base ? null : (
						<line
							className="monti-block-chart-grid"
							x1={left}
							x2={right}
							y1={y(value)}
							y2={y(value)}
							strokeDasharray="2 4"
						/>
					)}
					{hideYAxis ? null : (
						<text
							className="monti-block-chart-tick"
							x={left - 8}
							y={y(value)}
							textAnchor="end"
							dominantBaseline="central"
						>
							{text}
						</text>
					)}
				</g>
			))}
			<line className="monti-block-chart-axis" x1={left} x2={right} y1={base} y2={base} />
			{names.map((name, row) =>
				row % every === 0 ? (
					<text key={x(row)} className="monti-block-chart-label" x={x(row)} y={HEIGHT - 8} textAnchor="middle">
						{fitText(name, band * every - 4)}
					</text>
				) : null,
			)}
		</>
	);
}

/** 0에서 값까지의 막대. 값 쪽 끝만 둥글다. */
function barPath(x: number, width: number, base: number, end: number): string {
	const radius = Math.min(4, width / 2, Math.abs(end - base));
	const inner = end + (end < base ? radius : -radius);
	return [
		`M${point(x, base)}`,
		`L${point(x, inner)}`,
		`Q${point(x, end)} ${point(x + radius, end)}`,
		`L${point(x + width - radius, end)}`,
		`Q${point(x + width, end)} ${point(x + width, inner)}`,
		`L${point(x + width, base)}Z`,
	].join("");
}

/** 한 행에 나란히 선 막대들의 폭과, 계열마다의 가운데 자리. */
function barsIn({ spec: { series }, band, x }: Plot) {
	const slot = Math.min(50, (band * 0.72) / series.length);
	const width = Math.max(1, slot - 2);
	return { width, center: (row: number, at: number) => x(row) + slot * (at - (series.length - 1) / 2) };
}

function Bars({ plot, active }: { plot: Plot; active: number | null }) {
	const { spec, y, base } = plot;
	const { width, center } = barsIn(plot);
	return spec.series.map(({ key, colorToken }, at) => (
		<g key={key} fill={chartColor(colorToken)}>
			{spec.data.map((row, index) => {
				const x = center(index, at) - width / 2;
				return (
					<path
						key={x}
						className="monti-block-chart-bar"
						data-dim={(active !== null && active !== index) || undefined}
						d={barPath(x, width, base, y(numberIn(row, key)))}
					/>
				);
			})}
		</g>
	));
}

function Lines({ plot: { spec, x, y, base }, active }: { plot: Plot; active: number | null }) {
	const last = spec.data.length - 1;
	return spec.series.map(({ key, colorToken }) => {
		const color = chartColor(colorToken);
		const line = `M${spec.data.map((row, index) => point(x(index), y(numberIn(row, key)))).join("L")}`;
		const marked = last === 0 ? 0 : active;
		return (
			<g key={key}>
				{spec.type === "area" ? (
					<path
						className="monti-block-chart-area"
						fill={color}
						d={`${line}L${point(x(last), base)}L${point(x(0), base)}Z`}
					/>
				) : null}
				<path className="monti-block-chart-line" stroke={color} d={line} />
				{marked === null ? null : (
					<circle
						className="monti-block-chart-dot"
						fill={color}
						cx={x(marked)}
						cy={y(numberIn(spec.data[marked], key))}
						r={4}
					/>
				)}
			</g>
		);
	});
}

/** 막대나 점마다의 값. */
function Values({ plot }: { plot: Plot }) {
	const { spec, x, y } = plot;
	const { center } = barsIn(plot);
	return spec.series.map(({ key }, at) => (
		<g key={key} className="monti-block-chart-value">
			{spec.data.map((row, index) => {
				const value = numberIn(row, key);
				const place = spec.type === "bar" ? center(index, at) : x(index);
				return (
					<text key={place} x={place} y={y(value) + (value < 0 ? 16 : -6)} textAnchor="middle">
						{formatNumber(value)}
					</text>
				);
			})}
		</g>
	));
}

/** 행마다 세로로 긴 자리 하나. */
function spotsOf({ spec, band, left, x }: Plot, width: number): ChartSpot[] {
	const percent = (value: number) => Math.min(100, Math.max(0, (value / Math.max(1, width)) * 100));
	return spec.data.map((row, index) => {
		const [from, to] = [percent(left + band * index), percent(left + band * (index + 1))];
		return {
			key: String(index),
			title: textIn(row, spec.xKey),
			items: spec.series.map(({ key, label, colorToken }) => ({
				key,
				name: label,
				color: chartColor(colorToken),
				value: formatNumber(numberIn(row, key)),
			})),
			x: percent(x(index)),
			y: (TOP / HEIGHT) * 100,
			shape: `polygon(${from}% 0, ${to}% 0, ${to}% 100%, ${from}% 100%)`,
		};
	});
}

/** 막대 · 꺾은선 · 영역 차트. 담은 곳의 폭에 맞춰 다시 그려 글자 크기는 늘 같다. */
export function CartesianPlot({ spec }: { spec: CartesianChartSpec }) {
	const box = useRef<HTMLDivElement>(null);
	const width = useWidth(box, 640);
	const plot = plotOf(spec, width);
	return (
		<div ref={box}>
			<ChartSpots spots={spec.options.showTooltip ? spotsOf(plot, width) : []}>
				{(active) => (
					<svg viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden="true">
						<Axes plot={plot} />
						{spec.type === "bar" ? <Bars plot={plot} active={active} /> : <Lines plot={plot} active={active} />}
						{spec.options.showValues ? <Values plot={plot} /> : null}
					</svg>
				)}
			</ChartSpots>
		</div>
	);
}
