import { Link2 } from "lucide-react";
import type { ComponentProps, CSSProperties } from "react";
import { Icon } from "../foundation.ts";

// 번역 편집기 원문 칸의 표시들. 원문 블록의 강조 면 · 왼쪽 여백의 상태 칸 · 원문 제목 강조, 그리고 연결 모드의 연결 표시.
// 자리(px)는 부르는 쪽이 블록을 재서 준다. 모두 누름을 가로채지 않는 표시이거나(면 · 강조 · 연결 표시), 안의 `SourceMargin`만 누른다.

export interface SourceFaceProps {
	/** 강조할 글 블록의 자리(감싼 `relative isolate` 칸 기준 px). */
	top: number;
	left: number;
	width: number;
	height: number;
	/** 잇는 중인 원문이면 고른 면과 1px 주색 테두리, 아니면(커서가 있는 번역 블록과 이어진 원문) 옅은 채움. */
	linking?: boolean;
}

/**
 * 원문 글 블록 뒤에 까는 강조 면. 본문 렌더러 밖에 따로 서서(`-z-1`) 블록 자리 · 크기와 칸의 스크롤 폭을 바꾸지 않는다.
 * 감싼 칸이 `isolate`여야 면이 글 뒤, 칸 바탕 위에 선다.
 */
export function SourceFace({ top, left, width, height, linking = false }: SourceFaceProps) {
	const place = {
		"--face-y": `${top}px`,
		"--face-x": `${left}px`,
		"--face-w": `${width}px`,
		"--face-h": `${height}px`,
	} as CSSProperties;
	return (
		<div
			data-slot="source-face"
			data-linking={linking || undefined}
			aria-hidden="true"
			style={place}
			className="pointer-events-none absolute start-(--face-x) top-(--face-y) -z-1 h-(--face-h) w-(--face-w) rounded-control bg-fill data-[linking]:border data-[linking]:border-primary data-[linking]:bg-selected"
		/>
	);
}

export interface SourceGutterSlotProps extends Omit<ComponentProps<"fieldset">, "className" | "style"> {
	/** 본문 블록의 첫 줄 자리(감싼 칸 기준 px). 주면 본문 왼쪽 여백(86px 칸)에 그 높이로 서고, 없으면 감싼 칸(제목 여백)을 채운다. */
	place?: { top: number; height: number };
}

/**
 * 원문 블록 하나의 왼쪽 여백 칸. 이름(`aria-label`)을 가진 묶음(`fieldset`)이라 안의 상태 · 단추가 어느 블록의 것인지 읽힌다.
 * 브라우저 기본 테두리 · 여백을 지운다. `data-slot` · `data-*`와 `ref`는 뿌리 요소에 그대로 준다.
 */
export function SourceGutterSlot({ place, children, ...props }: SourceGutterSlotProps) {
	if (!place) {
		return (
			<fieldset data-slot="source-gutter-slot" className="m-0 h-full border-0 p-0" {...props}>
				{children}
			</fieldset>
		);
	}
	return (
		<fieldset
			data-slot="source-gutter-slot"
			style={{ "--source-y": `${place.top}px`, "--source-h": `${place.height}px` } as CSSProperties}
			className="absolute end-full top-(--source-y) m-0 flex h-(--source-h) w-21.5 items-center justify-end border-0 p-0 pe-2.5"
			{...props}
		>
			{children}
		</fieldset>
	);
}

/** 원문 제목 뒤의 옅은 강조 면(제목 입력칸에 커서가 있을 때). 제목 글자보다 좌우 10px · 위아래 6px 넓게 깔린다. 감싼 제목이 `relative isolate`여야 한다. */
export function SourceTitleHighlight() {
	return (
		<span
			data-slot="source-title-highlight"
			aria-hidden="true"
			className="pointer-events-none absolute -inset-x-2.5 -inset-y-1.5 -z-1 rounded-control bg-fill"
		/>
	);
}

/** 연결 모드에서 가리킨 블록의 왼쪽 여백에 서는 24px 주색 연결 표시. 블록과 8px 띄운다. 꾸밈이라 화면 읽기에는 숨긴다. */
export function LinkTargetBadge() {
	return (
		<span
			data-slot="link-target-mark"
			aria-hidden="true"
			className="pointer-events-none me-2 flex size-6 items-center justify-center rounded-mark bg-primary text-on-primary"
		>
			<Icon icon={Link2} size="sm" />
		</span>
	);
}
