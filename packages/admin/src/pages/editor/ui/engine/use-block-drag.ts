import type { Editor } from "@tiptap/react";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { computeDropTarget } from "../../model/drop-target.ts";
import { blockBox, blockPositions } from "./block-spots.ts";
import { type BlockPlace, moveBlockTo } from "./block-transforms.ts";
import { editBody, useCanvas } from "./body-host.tsx";
import { runEdgeScroll } from "./edge-scroll.ts";

/** 이만큼(px) 움직여야 끌기로 본다. 그보다 적으면 메뉴를 여는 누름이다. */
const DRAG_START = 4;

export interface BlockDrag {
	/** 끄는 블록의 자리. */
	pos: number;
	x: number;
	y: number;
	/** 지금 놓으면 갈 자리. 끄는 블록 위면 없다. */
	drop: BlockPlace | null;
}

/** 포인터 높이에서 놓일 자리. 끄는 항목 안의 항목들은 자신과 함께 움직이므로 빼고 잰다. */
function dropAt({ view, state }: Editor, pos: number, y: number): BlockPlace | null {
	const end = pos + (state.doc.nodeAt(pos)?.nodeSize ?? 0);
	const places = blockPositions(state.doc).filter((each) => each <= pos || each >= end);
	const boxes = places.map((each) => {
		const { top, height } = blockBox(view, each);
		return { top, bottom: top + height };
	});
	const target = computeDropTarget(y, boxes, places.indexOf(pos));
	const at = target && places[target.index];
	return target && at !== undefined && at !== null ? { pos: at, place: target.place } : null;
}

/** 놓일 자리까지 같은 끌기인지. 같으면 다시 그리지 않는다. */
const isSame = (a: BlockDrag, b: BlockDrag) =>
	a.x === b.x && a.y === b.y && a.drop?.pos === b.drop?.pos && a.drop?.place === b.drop?.place;

/** 끌기가 끝나며 따라오는 누름 한 번을 버린다. 손잡이 위에서 놓아도 메뉴가 열리지 않는다. */
function dropClick(): void {
	const swallow = (event: Event) => {
		event.preventDefault();
		event.stopPropagation();
	};
	window.addEventListener("click", swallow, { capture: true, once: true });
	setTimeout(() => window.removeEventListener("click", swallow, true), 0);
}

/** 손잡이로 블록 끌어 옮기기. 본문 위아래 가장자리에서는 스크롤된다. `Escape`를 누르면 옮기지 않고 그만둔다. */
export function useBlockDrag(editor: Editor) {
	const [drag, setDrag] = useState<BlockDrag | null>(null);
	const finish = useRef<(() => void) | null>(null);
	const canvas = useCanvas(editor);
	useEffect(() => () => finish.current?.(), []);

	const start = ({ button, pointerId, clientX, clientY, isPrimary }: ReactPointerEvent, pos: number) => {
		if (button !== 0 || !isPrimary || !canvas || finish.current) return;
		const listening = new AbortController();
		const on = { signal: listening.signal, capture: true };
		let now: BlockDrag | null = null;
		const stop = () => {
			listening.abort();
			finish.current = null;
			setDrag(null);
		};
		finish.current = stop;
		/** 포인터 자리에서 놓일 자리를 다시 잰다. 포인터가 본문 칸 위아래를 벗어나면 보이는 끝에서 잰다. */
		const update = (x: number, y: number) => {
			const { top, bottom } = canvas.getBoundingClientRect();
			const next = { pos, x, y, drop: dropAt(editor, pos, Math.min(Math.max(y, top), bottom)) };
			if (now && isSame(now, next)) return;
			now = next;
			setDrag(now);
		};
		const onMove = (event: PointerEvent) => {
			const { clientX: x, clientY: y } = event;
			if (event.pointerId !== pointerId) return;
			const starts = now === null;
			if (starts && Math.hypot(x - clientX, y - clientY) < DRAG_START) return;
			update(x, y);
			if (starts) {
				runEdgeScroll(canvas, { startY: clientY, pointerY: () => now?.y ?? clientY, signal: listening.signal });
			}
		};
		// 포인터가 멈춰 있어도 본문이 스크롤되면(가장자리 · 휠) 놓일 자리가 바뀐다.
		const onScroll = () => {
			if (now) update(now.x, now.y);
		};
		const onUp = (event: PointerEvent) => {
			if (event.pointerId !== pointerId) return;
			const drop = now?.drop;
			if (now) dropClick();
			stop();
			if (drop) editBody(editor, (tr) => moveBlockTo(tr, pos, drop), { scroll: false });
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || !now) return;
			event.preventDefault();
			event.stopPropagation();
			stop();
			window.addEventListener("pointerup", dropClick, { capture: true, once: true });
		};
		window.addEventListener("pointermove", onMove, on);
		window.addEventListener("pointerup", onUp, on);
		window.addEventListener(
			"pointercancel",
			(event) => {
				if (event.pointerId === pointerId) stop();
			},
			on,
		);
		window.addEventListener("keydown", onKeyDown, on);
		canvas.addEventListener("scroll", onScroll, on);
		// 창이 초점을 잃을 때만 받는다. `capture`로 받으면 안의 요소가 초점을 잃을 때도 온다.
		window.addEventListener("blur", stop, { signal: listening.signal });
	};
	return { drag, start };
}
