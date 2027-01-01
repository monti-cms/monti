import { isComposingKey } from "@monti-cms/admin";
import { useEffect, useRef } from "react";

/** 방향키를 스스로 쓰는 자리: 입력칸 · 본문 편집기와 그 메뉴. */
const USES_ARROWS =
	'input, textarea, select, [contenteditable="true"], .ma-editor-canvas, [data-slot="anchored"], [role="menu"], [role="listbox"]';

/** 상세 창 말고도 열린 창(확인 창 · 미디어 고르기 · 편집기 팝오버)이 있으면 방향키는 그 창의 것이다. */
const isAlone = () => document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length === 1;

/**
 * 상세 창에서 ←(−1) · →(1)를 눌렀을 때 `onStep`을 부른다. 조각이 바뀌며 초점을 쥔 것이 사라져도 계속 넘길 수 있게 창 전체에서 듣는다.
 * 글을 고치는 중이거나 조합키를 함께 누르면(브라우저의 뒤로 가기 등) 듣지 않는다.
 */
export function useArrowSteps(onStep: (step: -1 | 1) => void) {
	const latest = useRef(onStep);
	useEffect(() => {
		latest.current = onStep;
	});
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
			if (isComposingKey(event)) return;
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
			if (event.target instanceof Element && event.target.closest(USES_ARROWS)) return;
			if (!isAlone()) return;
			event.preventDefault();
			latest.current(event.key === "ArrowLeft" ? -1 : 1);
		};
		// Base UI의 대화상자는 방향키를 밖으로 내보내지 않으므로 내려가는 길에서 듣는다.
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, []);
}
