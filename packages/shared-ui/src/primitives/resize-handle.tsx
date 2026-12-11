import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { useUiLabels } from "./labels.tsx";

const KEY_STEP = 16;
const KEY_STEP_LARGE = 64;
const STORAGE_PREFIX = "monti-ui:width:";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

function readStored(key: string): number | undefined {
	try {
		const value = Number(globalThis.localStorage?.getItem(STORAGE_PREFIX + key));
		return Number.isFinite(value) && value > 0 ? value : undefined;
	} catch {
		return undefined;
	}
}

function writeStored(key: string, value: number | null) {
	try {
		if (value === null) globalThis.localStorage?.removeItem(STORAGE_PREFIX + key);
		else globalThis.localStorage?.setItem(STORAGE_PREFIX + key, String(value));
	} catch {
		// 저장소를 쓸 수 없으면(사생활 모드) 이번 화면에서만 기억한다.
	}
}

/** 끌어 바꾼 너비를 이 브라우저에 `key`로 기억한다. 두 번 누르면 시작 너비로 돌아간다. */
export function useResizableWidth({
	key,
	initial,
	min,
	max,
}: {
	key: string;
	initial: number;
	min: number;
	max: number;
}) {
	const [stored, setStored] = useState<number | null>(null);
	const [resizing, setResizing] = useState(false);
	useEffect(() => setStored(readStored(key) ?? null), [key]);
	const width = clamp(stored ?? initial, min, max);
	const change = useCallback(
		(next: number, commit: boolean) => {
			const value = clamp(next, min, max);
			setStored(value);
			setResizing(!commit);
			if (commit) writeStored(key, value);
		},
		[key, min, max],
	);
	const reset = useCallback(() => {
		setStored(null);
		setResizing(false);
		writeStored(key, null);
	}, [key]);
	return { width, min, max, change, reset, resizing };
}

export interface ResizeHandleProps {
	value: number;
	min: number;
	max: number;
	/** 끄는 동안(`commit` false)과 놓을 때 · 키를 누를 때(`commit` true). */
	onChange: (value: number, commit: boolean) => void;
	/** 두 번 누르면 시작 너비로. */
	onReset: () => void;
	/** 손잡이의 이름("사이드바 너비 조절"). 없으면 `UiLabels.resize`. */
	label?: string;
	/** 손잡이가 선 가장자리: `end`(오른쪽, 사이드바 · 열)는 오른쪽으로 끌면 넓어지고, `start`(왼쪽, 옆 패널)는 왼쪽으로 끌면 넓어진다. */
	edge?: "start" | "end";
	resizing?: boolean;
}

/**
 * 너비 손잡이: 가장자리에 걸친 8px 자리. 가리키거나 포커스가 오거나 끄는 동안 가운데에 1px 강조 선이 선다.
 * 포커스 후 ←→ 16px(Shift 64px), Home · End는 끝까지, 두 번 누르면 시작 너비로 돌아간다.
 */
export function ResizeHandle({
	value,
	min,
	max,
	onChange,
	onReset,
	label,
	edge = "end",
	resizing = false,
}: ResizeHandleProps) {
	const labels = useUiLabels();
	const drag = useRef<{ startX: number; startValue: number } | null>(null);
	const sign = edge === "end" ? 1 : -1;
	const dragged = (event: PointerEvent) =>
		drag.current ? drag.current.startValue + sign * (event.clientX - drag.current.startX) : value;
	return (
		// biome-ignore lint/a11y/useSemanticElements: 너비를 바꾸는 세로 손잡이는 ARIA의 포커스 가능한 separator다(hr은 포커스를 받지 않는다).
		<div
			role="separator"
			aria-orientation="vertical"
			aria-label={label ?? labels.resize}
			aria-valuenow={value}
			aria-valuemin={min}
			aria-valuemax={max}
			tabIndex={0}
			className="mt-resize"
			data-edge={edge}
			data-resizing={resizing || undefined}
			onPointerDown={(event) => {
				if (event.button !== 0) return;
				drag.current = { startX: event.clientX, startValue: value };
				event.preventDefault();
				event.currentTarget.setPointerCapture?.(event.pointerId);
			}}
			onPointerMove={(event) => {
				if (drag.current) onChange(dragged(event), false);
			}}
			onPointerUp={(event) => {
				if (!drag.current) return;
				const next = dragged(event);
				drag.current = null;
				onChange(next, true);
			}}
			onPointerCancel={() => {
				if (!drag.current) return;
				const { startValue } = drag.current;
				drag.current = null;
				onChange(startValue, true);
			}}
			onDoubleClick={onReset}
			onKeyDown={(event) => {
				const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
				const widen = edge === "end" ? "ArrowRight" : "ArrowLeft";
				const narrow = edge === "end" ? "ArrowLeft" : "ArrowRight";
				const next = { [widen]: value + step, [narrow]: value - step, Home: min, End: max }[event.key];
				if (next === undefined) return;
				event.preventDefault();
				onChange(Math.min(max, Math.max(min, next)), true);
			}}
		/>
	);
}
