import type { Editor } from "@tiptap/react";
import { type RefObject, useMemo, useRef, useState } from "react";
import type { SlashItem } from "../slash-menu.tsx";
import type { BodyHost } from "./body-host.tsx";
import { detectSlash, type SlashState } from "./floating-position.ts";

/** 친 글에 맞는 항목. 글자에 바로 붙은 `/`는 `1/2` 같은 글일 수 있어, 글줄 안에 넣는 항목을 이름으로 칠 때만 맞는다. */
function matchItems(items: readonly SlashItem[], slash: SlashState | null): SlashItem[] {
	if (!slash) return [];
	const { query, place } = slash;
	if (place === "attached") {
		return items.filter((item) => item.inline && query !== "" && item.label.toLowerCase().startsWith(query));
	}
	return items.filter((item) => item.label.toLowerCase().includes(query) || item.keywords.includes(query));
}

/** `/` 슬래시 메뉴의 상태와 글쇠. 문단 맨 앞이 아니면 맞는 항목이 있을 때만 뜬다. */
export function useSlashMenu(allItems: readonly SlashItem[], container: RefObject<HTMLElement | null>, host: BodyHost) {
	const [typed, setTyped] = useState<SlashState | null>(null);
	const [index, setIndex] = useState(0);
	const items = useMemo(() => matchItems(allItems, typed), [allItems, typed]);
	const slash = typed && (typed.place === "start" || items.length > 0) ? typed : null;

	const choose = (editor: Editor, item: SlashItem) => {
		if (slash) item.run(editor, slash.range, host);
		setTyped(null);
	};
	const move = (step: number) => setIndex((was) => (was + step + items.length) % items.length);
	const onKeyDown = (editor: Editor | null, event: KeyboardEvent): boolean => {
		if (!slash || !editor || event.isComposing || event.keyCode === 229) return false;
		const chosen = items[index] ?? items[0];
		if (event.key === "Escape") setTyped(null);
		else if (!chosen) return false;
		else if (event.key === "ArrowDown") move(1);
		else if (event.key === "ArrowUp") move(-1);
		else if (event.key === "Enter") choose(editor, chosen);
		else return false;
		event.preventDefault();
		return true;
	};
	const live = useRef(onKeyDown);
	live.current = onKeyDown;

	return {
		slash,
		items,
		index,
		choose,
		close: () => setTyped(null),
		/** 커서가 움직일 때마다 부른다. 메뉴를 띄울 자리면 참이다. */
		track: (editor: Editor): boolean => {
			const next = detectSlash(editor, container.current);
			setTyped(next);
			if (next) setIndex(0);
			return next !== null && (next.place === "start" || matchItems(allItems, next).length > 0);
		},
		handleKeyDown: (editor: Editor | null, event: KeyboardEvent) => live.current(editor, event),
	};
}
