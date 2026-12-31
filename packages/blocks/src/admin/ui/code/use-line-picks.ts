"use client";

import {
	type MouseEvent,
	type PointerEvent as ReactPointerEvent,
	type RefObject,
	useEffect,
	useRef,
	useState,
} from "react";
import type { CodeLines } from "../../model/code-lines";

/** 줄 번호 한 칸의 선택자. */
export const NUMBER = '[data-slot="code-number"]';

/** 화면의 높이 `y`에 있는 줄. 줄 번호 칸을 벗어나면 가장 가까운 끝의 줄이다. */
function lineAtHeight(frame: Element, y: number): number {
	const rows = [...frame.querySelectorAll<HTMLElement>(NUMBER)];
	const row = rows.find((each) => y < each.getBoundingClientRect().bottom) ?? rows.at(-1);
	return Number(row?.dataset.line ?? 1) - 1;
}

const between = (a: number, b: number): CodeLines => ({ start: Math.min(a, b), end: Math.max(a, b) + 1 });

/** 줄 번호를 눌러 · 끌어 · Shift로 이어 · 오른쪽 버튼으로 줄을 고른다. 다 고르면 `onPick`을 부른다. */
export function useLinePicks(frame: RefObject<HTMLElement | null>, onPick: () => void) {
	const [picked, setPicked] = useState<CodeLines | null>(null);
	const [picking, setPicking] = useState(false);
	/** Shift로 이을 때 시작하는 줄. */
	const from = useRef<number | null>(null);
	const stop = useRef(() => {});
	useEffect(() => () => stop.current(), []);

	const drag = (start: number) => {
		const move = ({ clientY }: PointerEvent) => {
			if (frame.current) setPicked(between(start, lineAtHeight(frame.current, clientY)));
		};
		const end = () => {
			stop.current();
			setPicking(false);
			onPick();
		};
		stop.current = () => {
			document.removeEventListener("pointermove", move);
			document.removeEventListener("pointerup", end);
			document.removeEventListener("pointercancel", end);
		};
		document.addEventListener("pointermove", move);
		document.addEventListener("pointerup", end);
		document.addEventListener("pointercancel", end);
		setPicking(true);
	};
	const numberProps = (line: number) => ({
		// 누를 때 본문의 커서와 초점을 옮기지 않는다.
		onMouseDown: (event: MouseEvent) => event.preventDefault(),
		onPointerDown: (event: ReactPointerEvent) => {
			if (event.button !== 0) return;
			const start = event.shiftKey ? (from.current ?? line) : line;
			from.current = start;
			setPicked(between(start, line));
			drag(start);
		},
		onContextMenu: (event: MouseEvent) => {
			event.preventDefault();
			if (!picked || line < picked.start || line >= picked.end) {
				from.current = line;
				setPicked(between(line, line));
			}
			onPick();
		},
	});
	return { picked, setPicked, picking, numberProps };
}
