import { userEvent } from "storybook/test";

/** 스토리에서 요소에 키보드로 초점을 주고, 초점이 갔는지 · 키보드 초점으로 보이는지 · 외곽선 모양을 돌려준다. */
export async function keyboardFocus(target: HTMLElement) {
	await userEvent.keyboard("{Shift}");
	target.focus();
	return {
		focused: document.activeElement === target,
		focusVisible: target.matches(":focus-visible"),
		outline: getComputedStyle(target).outlineStyle,
	};
}

/** 키보드 초점에 초점 선이 선 모습. */
export const OUTLINED = { focused: true, focusVisible: true, outline: "solid" };
