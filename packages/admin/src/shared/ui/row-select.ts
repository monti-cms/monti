import type { MouseEvent } from "react";

/** `Shift + mousedown` 시 브라우저의 파란 텍스트 드래그 선택을 막는다. */
export function preventShiftTextSelect(event: MouseEvent): void {
	if (event.shiftKey) event.preventDefault();
}

/** 표 행 클릭에서 `Shift + 클릭`은 열기 대신 구간 선택을, 일반 클릭은 열기를 실행한다. */
export function handleSelectableRowClick(
	event: MouseEvent,
	selected: boolean,
	onToggle: (checked: boolean, shiftKey: boolean) => void,
	onOpen: () => void,
): void {
	if (event.shiftKey) {
		event.preventDefault();
		window.getSelection()?.removeAllRanges();
		onToggle(!selected, true);
		return;
	}
	if (event.metaKey || event.ctrlKey || event.altKey || event.button !== 0) return;
	onOpen();
}

/** 행·타일 안 `<ItemLink>` 클릭에서 `Shift + 클릭`은 구간 선택, `Cmd/Ctrl + 클릭`은 새 탭 열기, 일반 클릭은 열기를 실행한다. */
export function handleSelectableLinkClick(
	event: MouseEvent,
	selected: boolean,
	onToggle: ((checked: boolean, shiftKey: boolean) => void) | undefined,
	onOpen: () => void,
): void {
	if (event.shiftKey && onToggle) {
		event.preventDefault();
		event.stopPropagation();
		window.getSelection()?.removeAllRanges();
		onToggle(!selected, true);
		return;
	}
	if (event.metaKey || event.ctrlKey || event.altKey || event.button !== 0) {
		event.stopPropagation();
		return;
	}
	event.preventDefault();
	event.stopPropagation();
	onOpen();
}
