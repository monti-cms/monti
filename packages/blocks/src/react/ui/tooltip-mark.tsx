"use client";

import type { MarkRenderProps } from "@monti-cms/render";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { tooltip } from "../../marks";

export type TooltipAttrs = z.input<typeof tooltip.attrs>;

/** 화면 가장자리와 말풍선 사이. */
const EDGE = 8;

/** 말풍선이 화면 밖으로 나가면 옆으로 밀고, 위에 자리가 없으면 글자 아래에 둔다. */
function keepInside(bubble: HTMLElement) {
	bubble.style.removeProperty("--monti-tooltip-shift");
	delete bubble.dataset.side;
	const { left, right, top } = bubble.getBoundingClientRect();
	const room = document.documentElement.clientWidth - EDGE;
	const shift = Math.max(EDGE - left, Math.min(0, room - right));
	bubble.style.setProperty("--monti-tooltip-shift", `${shift}px`);
	if (top < EDGE) bubble.dataset.side = "bottom";
}

/** 글자에 붙는 설명. 올리거나 초점을 두거나 두드리면 열린다. */
export function TooltipMark({ attrs, children }: MarkRenderProps<TooltipAttrs>) {
	const id = useId();
	const root = useRef<HTMLSpanElement>(null);
	const bubble = useRef<HTMLSpanElement>(null);
	const [open, setOpen] = useState(false);
	/** 고치는 본문의 글자는 초점을 받지 않는다. 받으면 누를 때 편집기가 초점을 잃는다. */
	const [editable, setEditable] = useState(false);
	useLayoutEffect(() => setEditable(root.current?.isContentEditable === true), []);
	useLayoutEffect(() => {
		if (open && bubble.current) keepInside(bubble.current);
	}, [open]);
	useEffect(() => {
		const { current } = root;
		const show = () => setOpen(true);
		const hide = () => setOpen(false);
		current?.addEventListener("focusin", show);
		current?.addEventListener("focusout", hide);
		return () => {
			current?.removeEventListener("focusin", show);
			current?.removeEventListener("focusout", hide);
		};
	}, []);
	useEffect(() => {
		if (!open) return;
		const press = (event: PointerEvent) => {
			if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
		};
		const close = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpen(false);
		};
		document.addEventListener("pointerdown", press);
		document.addEventListener("keydown", close);
		return () => {
			document.removeEventListener("pointerdown", press);
			document.removeEventListener("keydown", close);
		};
	}, [open]);
	return (
		<span
			ref={root}
			className="monti-block-tooltip"
			onPointerEnter={({ pointerType }) => pointerType !== "touch" && setOpen(true)}
			onPointerLeave={({ pointerType }) => pointerType !== "touch" && setOpen(false)}
			onPointerUp={({ pointerType }) => pointerType === "touch" && setOpen(!open)}
		>
			<span className="monti-block-tooltip-text" tabIndex={editable ? undefined : 0} aria-describedby={id}>
				{children}
			</span>
			<span ref={bubble} role="tooltip" id={id} className="monti-block-tooltip-bubble" hidden={!open}>
				{attrs.text}
			</span>
		</span>
	);
}
