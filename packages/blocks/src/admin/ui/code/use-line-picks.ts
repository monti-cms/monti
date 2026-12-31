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

/** 줄 번호를 눌러 · 끌어 · Shift로 이어 · 오른쪽 버튼이나 글쇠로 줄을 고른다. 다 고르면 고른 줄로 `onPick`을 부른다. */
export function useLinePicks(frame: RefObject<HTMLElement | null>, onPick: (lines: CodeLines) => void) {
	const [picked, setPicked] = useState<CodeLines | null>(null);
	/** 다시 그려지기 전에도 맞는, 마지막으로 고른 줄. */
	const last = useRef<CodeLines>({ start: 0, end: 1 });
	const choose = (lines: CodeLines) => {
		last.current = lines;
		setPicked(lines);
	};
	/** Shift로 이을 때 시작하는 줄. */
	const from = useRef<number | null>(null);
	const { picking, drag } = useDrag(frame, choose, () => onPick(last.current));
	/** 누른 줄까지 고르기 시작한다. Shift면 앞서 고른 줄부터다. */
	const begin = (line: number, isShift: boolean) => {
		const start = isShift ? (from.current ?? line) : line;
		from.current = start;
		choose(between(start, line));
		return start;
	};
	const numberProps = (line: number) => ({
		// 누를 때 본문의 커서와 초점을 옮기지 않는다.
		onMouseDown: (event: MouseEvent) => event.preventDefault(),
		onPointerDown: (event: ReactPointerEvent) => {
			if (event.button === 0) drag(begin(line, event.shiftKey));
		},
		// 마우스는 뗄 때 이미 골랐다. 글쇠로 누른 것은 누른 횟수가 0이다.
		onClick: (event: MouseEvent) => {
			if (event.detail !== 0) return;
			begin(line, event.shiftKey);
			onPick(last.current);
		},
		onContextMenu: (event: MouseEvent) => {
			event.preventDefault();
			if (!picked || line < picked.start || line >= picked.end) begin(line, false);
			else last.current = picked;
			onPick(last.current);
		},
	});
	return { picked, setPicked, picking, numberProps };
}
