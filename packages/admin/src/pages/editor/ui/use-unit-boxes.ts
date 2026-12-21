import { useLayoutEffect, useState } from "react";

// 원문 칸 본문 렌더러(`BodyEditor readOnly`) 안의 원문 블록마다, 왼쪽 여백의 상태 · 단추가 설 자리(블록 첫 줄)를 잰다.

/** 글 블록 뒤에 까는 강조 면의 자리(본문 칸 기준). 모서리는 늘 `control`이다. */
export interface UnitFace {
	top: number;
	left: number;
	width: number;
	height: number;
}

/** 원문 블록 하나의 여백 자리: 본문 칸 맨 위에서의 거리, 첫 줄(또는 카드 머리)의 높이, 블록 요소와 강조 면(제 상자가 있는 블록은 없음). */
export interface UnitBox {
	top: number;
	height: number;
	el: HTMLElement;
	face: UnitFace | null;
}

const NO_BOXES: ReadonlyMap<string, UnitBox> = new Map();

/**
 * 제 테두리 · 바탕이 있는 블록(코드 · 파일 · 그림 · 표 · 원문 그대로 블록). 강조할 때 바깥에 면을 덧대지 않고 제 상자의 테두리 ·
 * 바탕을 바꾼다(`editor.css`).
 */
const SELF_BOXED = "[data-monti-code], [data-monti-file], [data-monti-image], .ma-table-wrap, [data-monti-raw-block]";

/**
 * 블록 종류별 첫 줄(또는 카드 머리)의 높이. 원문 칸 여백의 상태 · 단추와 번역 칸 연결 모드의 연결 표시가 이 높이의 가운데에 선다.
 */
export function firstLineHeight(el: HTMLElement, height: number): number {
	if (el.matches("[data-monti-code]")) {
		// 머리의 위아래를 같은 거리로 감싸는 높이라, 그 가운데가 머리 가운데와 맞는다.
		const header = el.querySelector<HTMLElement>('[data-slot="code-block-header"]');
		if (!header) return 38;
		const er = el.getBoundingClientRect();
		const hr = header.getBoundingClientRect();
		return Math.min((hr.top - er.top) * 2 + hr.height, height);
	}
	if (el.matches("[data-monti-file]")) return height;
	if (el.matches("[data-monti-image]")) return Math.min(28, height);
	if (el.matches(".ma-table-wrap")) {
		// 첫 칸의 첫 줄을 위아래 같은 거리로 감싸는 높이라, 그 가운데가 첫 줄 글자 가운데와 맞는다.
		const cell = el.querySelector<HTMLElement>("th, td");
		if (!cell) return Math.min(46, height);
		const er = el.getBoundingClientRect();
		const cr = cell.getBoundingClientRect();
		const cs = getComputedStyle(cell);
		const inset = cr.top - er.top + (Number.parseFloat(cs.paddingTop) || 0);
		const line = Number.parseFloat(cs.lineHeight) || 28;
		return Math.min(inset * 2 + line, height);
	}
	if (el.matches("[data-monti-raw-block]")) return Math.min(height, 44);
	return Math.min(Number.parseFloat(getComputedStyle(el).lineHeight) || 28, height);
}

/**
 * 강조 면이 글 둘레로 넓어지는 만큼(px): 위아래 6 · 좌우 10이다. 인용 안의 글은 인용 선을(왼쪽 8),
 * 목록 · 할 일 항목의 글은 점 · 번호 · 체크박스를(왼쪽 4) 덮지 않는다.
 */
function faceRoom(el: HTMLElement): { x: number; y: number; start: number } {
	if (el.parentElement?.matches("blockquote")) return { x: 10, y: 6, start: 8 };
	if (el.closest('li:not([data-slot="footnote-item"]), .node-taskItem')) return { x: 10, y: 6, start: 4 };
	return { x: 10, y: 6, start: 10 };
}

function faceOf(el: HTMLElement, rect: DOMRect, origin: DOMRect): UnitFace | null {
	if (el.matches(SELF_BOXED)) return null;
	const room = faceRoom(el);
	return {
		top: Math.round(rect.top - origin.top - room.y),
		left: Math.round(rect.left - origin.left - room.start),
		width: Math.round(rect.width + room.start + room.x),
		height: Math.round(rect.height + room.y * 2),
	};
}

function measure(wrap: HTMLElement, ids: readonly string[]): Map<string, UnitBox> {
	const origin = wrap.getBoundingClientRect();
	const boxes = new Map<string, UnitBox>();
	for (const id of ids) {
		const el = wrap.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(id)}"]`);
		if (!el) continue;
		const rect = el.getBoundingClientRect();
		const height = Math.round(firstLineHeight(el, rect.height));
		boxes.set(id, { top: Math.round(rect.top - origin.top), height, el, face: faceOf(el, rect, origin) });
	}
	return boxes;
}

const sameFace = (a: UnitFace | null, b: UnitFace | null) =>
	a === b ||
	(a !== null && b !== null && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

function sameBoxes(prev: ReadonlyMap<string, UnitBox>, next: ReadonlyMap<string, UnitBox>): boolean {
	if (prev.size !== next.size) return false;
	for (const [id, box] of next) {
		const was = prev.get(id);
		if (!was || was.top !== box.top || was.height !== box.height || was.el !== box.el) return false;
		if (!sameFace(was.face, box.face)) return false;
	}
	return true;
}

/**
 * 원문 블록(`ids`, 서버가 준 차례)의 여백 자리를 잰다. 본문 칸(`wrap`)의 크기 · 글이 바뀌거나, 행 맞춤이 위 여백을 바꿔
 * (`style[data-row-align]`) 블록이 움직이면 다시 잰다. 자리가 그대로면 다시 그리지 않는다.
 */
export function useUnitBoxes(wrap: HTMLElement | null, ids: readonly string[]): ReadonlyMap<string, UnitBox> {
	const [boxes, setBoxes] = useState(NO_BOXES);
	const idsKey = ids.join("\n");
	useLayoutEffect(() => {
		if (!wrap) return;
		const list = idsKey ? idsKey.split("\n") : [];
		let frame = 0;
		let alignSheet: Element | null = null;
		const resize = new ResizeObserver(() => schedule());
		const watch = new MutationObserver(() => schedule());
		// 행 맞춤의 높이 시트는 바깥(부모)이 나중에 만들어, 잴 때마다 찾아 붙인다.
		const follow = () => {
			const editor = wrap.querySelector(".ProseMirror");
			if (editor) resize.observe(editor);
			const sheet = wrap.closest("[data-align-scope]")?.querySelector(":scope > style[data-row-align]") ?? null;
			if (!sheet || sheet === alignSheet) return;
			alignSheet = sheet;
			watch.observe(sheet, { childList: true, characterData: true, subtree: true });
		};
		const sync = () => {
			frame = 0;
			follow();
			const next = measure(wrap, list);
			setBoxes((prev) => (sameBoxes(prev, next) ? prev : next));
		};
		function schedule() {
			if (frame === 0) frame = requestAnimationFrame(sync);
		}
		sync();
		resize.observe(wrap);
		watch.observe(wrap, { childList: true, characterData: true, subtree: true });
		return () => {
			if (frame !== 0) cancelAnimationFrame(frame);
			resize.disconnect();
			watch.disconnect();
		};
	}, [wrap, idsKey]);
	return boxes;
}
