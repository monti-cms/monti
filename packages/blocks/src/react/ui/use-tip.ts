"use client";

import { type PointerEvent as ReactPointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";

/** 올리거나 초점을 두거나 두드리면 열리는 설명. `root`에 글자와 말풍선을 함께 담는다. */
export function useTip() {
	const root = useRef<HTMLSpanElement>(null);
	const [open, setOpen] = useState(false);
	/** 고치는 본문의 글자는 초점을 받지 않는다. 받으면 누를 때 편집기가 초점을 잃는다. */
	const [editable, setEditable] = useState(false);
	useLayoutEffect(() => setEditable(root.current?.isContentEditable === true), []);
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
	const handlers = {
		onPointerEnter: ({ pointerType }: ReactPointerEvent) => pointerType !== "touch" && setOpen(true),
		onPointerLeave: ({ pointerType }: ReactPointerEvent) => pointerType !== "touch" && setOpen(false),
		onPointerUp: ({ pointerType }: ReactPointerEvent) => pointerType === "touch" && setOpen(!open),
	};
	return { root, open, tabIndex: editable ? undefined : 0, handlers };
}
