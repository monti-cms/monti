import { type KeyboardEvent, type MouseEvent, type PointerEvent, useEffect, useRef, useState } from "react";

// 가장자리를 끌거나 화살표 글쇠로 너비를 바꾸는 손잡이의 동작(이미지 모서리 · 표의 열 경계). 모양은 부품이 맡고 index.ts로 내보내지 않는다.

/** 화살표를 한 번 누를 때 바뀌는 너비(px). */
const KEY_STEP = 16;

export interface DragSizeProps {
	/** 지금 화면에 그려진 너비(px). */
	value: number;
	min: number;
	max: number;
	/** 새 너비(px). 끄는 동안은 `done`이 거짓이고, 놓거나 글쇠로 바꾸면 참이다. Escape로 그만두면 처음 너비가 온다. */
	onChange: (next: number, done: boolean) => void;
	/** 취소 시 미리 보인 값을 거둔다. 생략하면 기존처럼 onChange에 처음 너비와 done을 전달한다. */
	onCancel?: (start: number) => void;
}

/** `pull`은 포인터가 1px 움직일 때 바뀌는 너비다. 왼쪽 가장자리는 음수, 양쪽으로 함께 자라면 2배. */
export function useDragSize({ value, min, max, onChange, onCancel }: DragSizeProps, pull = 1) {
	const held = useRef<{ id: number; target: HTMLElement; x: number; value: number; moved: boolean } | null>(null);
	const [dragging, setDragging] = useState(false);
	const limit = (next: number) => Math.round(Math.min(max, Math.max(min, next)));

	const finish = (result: { kind: "commit"; value: number } | { kind: "cancel" }) => {
		const from = held.current;
		if (!from) return;
		held.current = null;
		setDragging(false);
		if (from.target.hasPointerCapture(from.id)) from.target.releasePointerCapture(from.id);
		if (!from.moved) return;
		if (result.kind === "commit") onChange(result.value, true);
		else if (onCancel) onCancel(from.value);
		else onChange(from.value, true);
	};
	const cancel = () => finish({ kind: "cancel" });
	const cancelPointer = (event: PointerEvent<HTMLElement>) => {
		if (held.current?.id === event.pointerId) cancel();
	};
	const giveUp = useRef(cancel);
	useEffect(() => {
		giveUp.current = cancel;
	});
	// 손잡이가 사라져도 포인터 캡처 상실 이벤트가 해당 손잡이에 전달된다는 보장은 없다.
	useEffect(() => () => giveUp.current(), []);
	// 끄는 동안 초점은 본문에 남으므로 Escape는 창에서 듣는다. 본문이 고른 블록을 놓기 전에 먼저 받는다.
	useEffect(() => {
		if (!dragging) return;
		const onKeyDown = (event: globalThis.KeyboardEvent) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopPropagation();
			giveUp.current();
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [dragging]);

	return {
		dragging,
		handlers: {
			onPointerDown: (event: PointerEvent<HTMLElement>) => {
				if (event.button !== 0 || !event.isPrimary || held.current) return;
				event.stopPropagation();
				event.currentTarget.setPointerCapture(event.pointerId);
				held.current = { id: event.pointerId, target: event.currentTarget, x: event.clientX, value, moved: false };
				setDragging(true);
			},
			onPointerMove: (event: PointerEvent<HTMLElement>) => {
				const from = held.current;
				if (!from || from.id !== event.pointerId || (!from.moved && event.clientX === from.x)) return;
				from.moved = true;
				onChange(limit(from.value + (event.clientX - from.x) * pull), false);
			},
			onPointerUp: (event: PointerEvent<HTMLElement>) => {
				const from = held.current;
				// 눌렀다가 그대로 놓은 것은 바꾼 것이 아니다.
				if (!from || from.id !== event.pointerId) return;
				const next = limit(from.value + (event.clientX - from.x) * pull);
				if (next === Math.round(from.value)) cancel();
				else finish({ kind: "commit", value: next });
			},
			onPointerCancel: cancelPointer,
			onLostPointerCapture: cancelPointer,
			// 누를 때 본문의 초점과 고른 블록을 빼앗지 않는다.
			onMouseDown: (event: MouseEvent<HTMLElement>) => event.preventDefault(),
			onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
				const next = { ArrowRight: value + KEY_STEP, ArrowLeft: value - KEY_STEP, Home: min, End: max }[event.key];
				if (next === undefined) return;
				event.preventDefault();
				event.stopPropagation();
				onChange(limit(next), true);
			},
		},
	};
}
