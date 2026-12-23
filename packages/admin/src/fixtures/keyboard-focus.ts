import { expect, userEvent, waitFor } from "storybook/test";

async function focusByKeyboard(target: HTMLElement) {
	await userEvent.keyboard("{Shift}");
	target.focus();
	return { focused: document.activeElement === target, focusVisible: target.matches(":focus-visible") };
}

/** 스토리에서 요소에 키보드로 초점을 주고, 초점이 갔는지 · 키보드 초점으로 보이는지 · 외곽선 모양을 돌려준다. */
export async function keyboardFocus(target: HTMLElement) {
	return { ...(await focusByKeyboard(target)), outline: getComputedStyle(target).outlineStyle };
}

/** 타일을 덮은 이름 링크에 키보드로 초점을 주고, 고리를 대신 그리는 타일(또는 카드의 틀)의 헤일로가 다 설 때까지 기다린다. */
export async function tileKeyboardFocus(link: HTMLElement) {
	const state = await focusByKeyboard(link);
	const tile = link.closest("article") as HTMLElement;
	// `CompactTile`은 타일이, `TileCard`는 안의 미리보기 틀이 그린다.
	const ring = tile.hasAttribute("data-variant") ? tile : tile.firstElementChild;
	await waitFor(() => expect(getComputedStyle(ring as HTMLElement).boxShadow).toMatch(/0px 0px 0px 3px/));
	return state;
}

/** 키보드 초점에 초점 선이 선 모습. */
export const OUTLINED = { focused: true, focusVisible: true, outline: "solid" };

/** 타일 전체에 초점 고리가 선 모습. */
export const TILE_RINGED = { focused: true, focusVisible: true };
