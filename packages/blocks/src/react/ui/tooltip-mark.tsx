"use client";

import type { MarkRenderProps } from "@monti-cms/render";
import { useId, useLayoutEffect, useRef } from "react";
import type { z } from "zod";
import type { tooltip } from "../../marks";
import { useTip } from "./use-tip";

export type TooltipAttrs = z.input<typeof tooltip.attrs>;

/** 보이는 곳의 가장자리와 말풍선 사이. */
const EDGE = 8;

/** `element`가 잘리지 않고 보이는 가로 범위. 화면과, 옆으로 넘친 것을 자르는 조상들이 겹치는 곳이다. */
function visibleRange(element: HTMLElement): [left: number, right: number] {
	let [left, right] = [0, document.documentElement.clientWidth];
	// `body`의 `overflow`는 화면에 적용되어 `body`의 폭에서 자르지 않는다.
	for (let box = element.parentElement; box && box !== document.body; box = box.parentElement) {
		if (getComputedStyle(box).overflowX === "visible") continue;
		const rect = box.getBoundingClientRect();
		[left, right] = [Math.max(left, rect.left), Math.min(right, rect.right)];
	}
	return [left + EDGE, right - EDGE];
}

/** 말풍선이 보이는 범위를 벗어나면 옆으로 밀고, 위에 자리가 없으면 글자 아래에 둔다. */
function keepInside(bubble: HTMLElement) {
	const [start, end] = visibleRange(bubble);
	bubble.style.setProperty("--monti-tooltip-room", `${end - start}px`);
	bubble.style.removeProperty("--monti-tooltip-shift");
	delete bubble.dataset.side;
	const { left, right, top } = bubble.getBoundingClientRect();
	const shift = Math.max(start - left, Math.min(0, end - right));
	bubble.style.setProperty("--monti-tooltip-shift", `${shift}px`);
	if (top < EDGE) bubble.dataset.side = "bottom";
}

/** 글자에 붙는 설명. 올리거나 초점을 두거나 두드리면 열린다. */
export function TooltipMark({ attrs, children }: MarkRenderProps<TooltipAttrs>) {
	const id = useId();
	const { root, open, tabIndex, handlers } = useTip();
	const bubble = useRef<HTMLSpanElement>(null);
	useLayoutEffect(() => {
		if (open && bubble.current) keepInside(bubble.current);
	}, [open]);
	return (
		<span ref={root} className="monti-block-tooltip" {...handlers}>
			<span className="monti-block-tooltip-text" tabIndex={tabIndex} aria-describedby={id}>
				{children}
			</span>
			<span ref={bubble} role="tooltip" id={id} className="monti-block-tooltip-bubble" hidden={!open}>
				{attrs.text}
			</span>
		</span>
	);
}
