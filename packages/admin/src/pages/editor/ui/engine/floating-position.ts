import type { Editor } from "@tiptap/react";

export interface FloatingPos {
	top: number;
	left: number;
}

export interface SlashState {
	query: string;
	range: { from: number; to: number };
	pos: FloatingPos;
	/** 문단 맨 앞이면 `start`, 글 중간이면 `text`, 글자에 바로 붙었으면 `attached`. */
	place: "start" | "text" | "attached";
}

/** 현재 커서 위치에서 슬래시 메뉴(`/...`) 조건과 좌표를 찾는다. 화면 하단이 좁으면 위로 뒤집는다. */
export function detectSlash(editor: Editor, container: HTMLElement | null): SlashState | null {
	const { selection } = editor.state;
	if (!selection.empty) return null;
	const { $from } = selection;
	if ($from.parent.type.name !== "paragraph") return null;
	const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
	const typed = /\/[^\s/]*$/.exec(textBefore);
	if (!typed) return null;
	const before = textBefore.slice(0, typed.index);
	const coords = editor.view.coordsAtPos(selection.from);
	const rect = container?.getBoundingClientRect();
	const menuHeight = 320;
	const spaceBelow = window.innerHeight - coords.bottom;
	const flipUp = spaceBelow < menuHeight + 16 && coords.top > menuHeight;
	const top = rect ? Math.max(0, flipUp ? coords.top - rect.top - menuHeight - 6 : coords.bottom - rect.top + 6) : 0;
	const left = rect ? Math.max(0, Math.min(coords.left - rect.left, Math.max(0, rect.width - 216))) : 0;
	return {
		query: typed[0].slice(1).toLowerCase(),
		range: { from: selection.from - typed[0].length, to: selection.from },
		pos: { top, left },
		place: before === "" ? "start" : /\s$/.test(before) ? "text" : "attached",
	};
}

/** 선택 영역 위(위 공간이 좁으면 아래) 인라인 서식 막대 좌표를 구한다. */
export function detectSelectionToolbar(editor: Editor, container: HTMLElement | null): FloatingPos | null {
	const { selection } = editor.state;
	if (selection.empty || editor.isActive("codeBlock") || editor.isActive("montiRawBlock")) return null;
	const selectedText = editor.state.doc.textBetween(selection.from, selection.to, " ");
	if (selectedText.trim() === "") return null;
	const start = editor.view.coordsAtPos(selection.from);
	const end = editor.view.coordsAtPos(selection.to);
	const rect = container?.getBoundingClientRect();
	if (!rect) return { top: 0, left: 0 };
	const scrollViewport = container?.closest("[data-slot=scroll-area-viewport]");
	const visibleTop = scrollViewport ? scrollViewport.getBoundingClientRect().top : Math.max(0, rect.top);
	const aboveTop = start.top - rect.top - 48;
	const flipBelow = start.top - visibleTop < 56 || aboveTop < 0;
	const top = flipBelow ? end.bottom - rect.top + 8 : aboveTop;
	const left = Math.max(0, Math.min(start.left - rect.left, Math.max(0, rect.width - 360)));
	return { top, left };
}
