import { GripHorizontal, GripVertical, Plus } from "lucide-react";
import type { ReactElement } from "react";
import { type DragSizeProps, useDragSize } from "../lib/use-drag-size.ts";
import { focusRing } from "../lib/utils.ts";
import { EditorButton, type EditorButtonProps } from "./editor-button.tsx";

// 표 가장자리의 도구. 보이는 조각은 얇고, 누르는 영역(touch-target)은 24px 이상이다.

const PIECE =
	"state-layer pointer-events-auto rounded-full bg-fill text-ink-soft hover:text-ink aria-expanded:bg-primary aria-expanded:text-on-primary data-active:bg-primary data-active:text-on-primary";

export interface TableGripProps extends Omit<EditorButtonProps, "look" | "named" | "children" | "onGrab"> {
	/** `column`은 열 위쪽의 가로 조각, `row`는 행 왼쪽의 세로 조각. */
	along: "column" | "row";
	/** 손잡이 이름(`2열 메뉴`). */
	label: string;
	/** 메뉴를 바깥에서 열었을 때처럼, 이 열 · 행을 다루는 중인 모습으로 둔다. */
	active?: boolean;
	/** 메뉴 버튼으로 감싼다: `trigger={(grip) => <Menu trigger={grip}>…</Menu>}`. */
	trigger?: (grip: ReactElement) => ReactElement;
}

/** 커서가 있는 열 · 행의 손잡이. `Anchored`의 `table-above` · `table-left`에 담는다. 눌러도 커서는 칸에 남는다. */
export function TableGrip({ along, active = false, trigger, ...props }: TableGripProps) {
	const Grip = along === "column" ? GripHorizontal : GripVertical;
	const grip = (
		<EditorButton
			data-slot="table-grip"
			data-along={along}
			data-active={active || undefined}
			data-monti-surface="block"
			look={`${PIECE} ${along === "column" ? "h-3 w-6" : "h-6 w-3"}`}
			{...props}
		>
			<span
				data-slot="touch-target"
				aria-hidden="true"
				className="absolute top-1/2 left-1/2 size-6 -translate-x-1/2 -translate-y-1/2"
			/>
			<Grip className="size-3" strokeWidth={1.75} aria-hidden="true" />
		</EditorButton>
	);
	return trigger ? trigger(grip) : grip;
}

export interface TableAddStripProps extends Omit<EditorButtonProps, "look" | "named" | "children" | "onGrab"> {
	/** `column`은 표 오른쪽의 세로 띠(열 더하기), `row`는 표 아래의 가로 띠(행 더하기). */
	along: "column" | "row";
	/** 하는 일(`열 추가`). */
	label: string;
}

/** 표 끝의 `+` 띠(두께 16px). 담은 상자의 길이를 채우므로, 표 끝에서 4px 떨어진 상자를 `Anchored place="over-box"`로 준다. */
export function TableAddStrip({ along, ...props }: TableAddStripProps) {
	return (
		<EditorButton
			data-slot="table-add-strip"
			data-along={along}
			data-monti-surface="block"
			look={`${PIECE} ${along === "column" ? "h-full w-4" : "h-4 w-full"}`}
			{...props}
		>
			<span
				data-slot="touch-target"
				aria-hidden="true"
				className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 ${along === "column" ? "h-full min-h-6 w-6" : "h-6 w-full min-w-6"}`}
			/>
			<Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
		</EditorButton>
	);
}

export interface TableColumnResizeProps extends DragSizeProps {
	/** 손잡이 이름(`2열 너비`). */
	label: string;
}

/**
 * 열 경계를 끄는 손잡이. 평소에는 보이지 않고, 가리키거나 끄는 동안 경계에 2px 선이 선다. 글쇠로도 바꾼다(←→ 16px씩, Home · End는 끝까지).
 * 담은 상자를 채우므로, 열의 오른쪽 경계를 가운데에 둔 너비 24px · 표 높이의 상자를 `Anchored place="over-box"`로 준다.
 */
export function TableColumnResize({ label, ...size }: TableColumnResizeProps) {
	const { dragging, handlers } = useDragSize(size);
	return (
		<div
			role="slider"
			tabIndex={0}
			aria-label={label}
			aria-valuenow={Math.round(size.value)}
			aria-valuemin={size.min}
			aria-valuemax={size.max}
			data-slot="table-column-resize"
			data-dragging={dragging || undefined}
			className={`group/resize pointer-events-auto flex size-full min-w-6 cursor-col-resize touch-none select-none justify-center rounded-mark outline-none ${focusRing}`}
			{...handlers}
		>
			<span
				aria-hidden="true"
				className="pointer-events-none h-full w-0.5 bg-transparent transition-colors duration-150 ease-out group-hover/resize:bg-primary group-focus-visible/resize:bg-primary group-data-dragging/resize:bg-primary motion-reduce:transition-none"
			/>
		</div>
	);
}
