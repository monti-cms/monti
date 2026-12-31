"use client";

import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";

/** 이름 하나와 그 색. */
export interface ChartName {
	key: string;
	name: string;
	color: string;
}

/** 가리키거나 초점을 옮길 수 있는 자리 하나와, 거기서 보일 것. */
export interface ChartSpot {
	key: string;
	title: string;
	items: readonly (ChartName & { value: string })[];
	/** 말풍선이 설 가로 자리와 세로 자리(%). */
	x: number;
	y: number;
	/** 누르는 곳의 모양. 차트의 크기를 100%로 본 `polygon()`이다. */
	shape: string;
}

/** 요소의 폭. 아직 재지 못했으면 `initial`이다. */
export function useWidth(ref: RefObject<HTMLElement | null>, initial: number): number {
	const [width, setWidth] = useState(initial);
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const watch = new ResizeObserver(([entry]) => {
			const next = Math.round(entry?.contentRect.width ?? 0);
			if (next > 0) setWidth(next);
		});
		watch.observe(element);
		return () => watch.disconnect();
	}, [ref]);
	return width;
}

/** 색 이름표들. */
export function ChartLegend({ names }: { names: readonly ChartName[] }) {
	return (
		<ul className="monti-block-chart-legend">
			{names.map(({ key, name, color }) => (
				<li key={key}>
					<span className="monti-block-chart-swatch" style={{ background: color }} />
					{name}
				</li>
			))}
		</ul>
	);
}

/** 가리킨 자리의 값들. 가운데에서 먼 쪽으로 펼쳐 차트 밖으로 나가지 않는다. */
function ChartTooltip({ spot: { title, items, x, y } }: { spot: ChartSpot }) {
	const side = x < 50 ? { left: `${x}%` } : { right: `${100 - x}%` };
	return (
		<div role="tooltip" className="monti-block-chart-tooltip" style={{ ...side, top: `${y}%` }}>
			{title ? <strong>{title}</strong> : null}
			{items.map(({ key, name, color, value }) => (
				<span key={key}>
					<span className="monti-block-chart-swatch" style={{ background: color }} />
					<span>{name}</span>
					<b>{value}</b>
				</span>
			))}
		</div>
	);
}

const STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** 키를 눌러 옮겨 갈 자리. 옮기는 키가 아니면 `undefined`다. */
function targetOf(key: string, index: number, count: number): number | undefined {
	if (key === "Home") return 0;
	if (key === "End") return count - 1;
	const step = STEPS[key];
	return step === undefined ? undefined : Math.min(count - 1, Math.max(0, index + step));
}

export interface ChartSpotsProps {
	spots: readonly ChartSpot[];
	/** 가리킨 자리의 차례. 그림이 그 자리를 돋보이게 한다. */
	children: (active: number | null) => ReactNode;
}

/** 그림 위에 겹친 누르는 자리들. 가리키거나 초점을 받으면 말풍선이 뜨고, 화살표 키로 옮겨 다닌다. */
export function ChartSpots({ spots, children }: ChartSpotsProps) {
	const list = useRef<HTMLDivElement>(null);
	const [active, setActive] = useState<number | null>(null);
	/** Tab 키로 들어갈 자리. */
	const [entry, setEntry] = useState(0);
	const show = (index: number) => {
		setActive(index);
		setEntry(index);
	};
	const move = (event: KeyboardEvent, index: number) => {
		if (event.key === "Escape") setActive(null);
		const target = targetOf(event.key, index, spots.length);
		if (target === undefined || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		list.current?.querySelectorAll<HTMLElement>("button")[target]?.focus();
	};
	const spot = active === null ? undefined : spots[active];
	return (
		<div ref={list} className="monti-block-chart-plot">
			{children(active)}
			{spots.map(({ key, title, items, shape }, index) => (
				<button
					key={key}
					type="button"
					className="monti-block-chart-spot"
					style={{ clipPath: shape }}
					aria-label={[title, ...items.map(({ name, value }) => `${name} ${value}`)].filter(Boolean).join(", ")}
					tabIndex={index === Math.min(entry, spots.length - 1) ? 0 : -1}
					onPointerEnter={() => show(index)}
					onPointerLeave={() => setActive(null)}
					onFocus={() => show(index)}
					onBlur={() => setActive(null)}
					onKeyDown={(event) => move(event, index)}
				/>
			))}
			{spot ? <ChartTooltip spot={spot} /> : null}
		</div>
	);
}
