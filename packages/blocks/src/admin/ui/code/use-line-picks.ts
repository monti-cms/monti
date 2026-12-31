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

/** 손을 뗄 때까지 포인터를 따라간다. 돌려준 함수는 따라가기를 그만둔다. */
function followPointer(onMove: (y: number) => void, onEnd: () => void): () => void {
	const listeners = new AbortController();
	const { signal } = listeners;
	const end = () => {
		listeners.abort();
		onEnd();
	};
	document.addEventListener("pointermove", ({ clientY }) => onMove(clientY), { signal });
	document.addEventListener("pointerup", end, { signal });
	document.addEventListener("pointercancel", end, { signal });
	return () => listeners.abort();
}

/** 줄 `start`부터 포인터가 있는 줄까지 끌어 고른다. */
function useDrag(frame: RefObject<HTMLElement | null>, onMove: (lines: CodeLines) => void, onEnd: () => void) {
	const [picking, setPicking] = useState(false);
	const stop = useRef(() => {});
	useEffect(() => () => stop.current(), []);
	const drag = (start: number) => {
		stop.current();
		stop.current = followPointer(
			(y) => frame.current && onMove(between(start, lineAtHeight(frame.current, y))),
			() => {
				setPicking(false);
				onEnd();
			},
		);
		setPicking(true);
	};
	return { picking, drag };
}

/** 줄 번호를 눌러 · 끌어 · Shift로 이어 · 오른쪽 버튼으로 줄을 고른다. 다 고르면 `onPick`을 부른다. */
export function useLinePicks(frame: RefObject<HTMLElement | null>, onPick: () => void) {
	const [picked, setPicked] = useState<CodeLines | null>(null);
	/** Shift로 이을 때 시작하는 줄. */
	const from = useRef<number | null>(null);
	const { picking, drag } = useDrag(frame, setPicked, onPick);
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
