import { markDialogEscapeHandled } from "@monti-cms/ui";
import { closeHistory, isHistoryTransaction } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { useMemo, useRef, useState } from "react";
import { isComposingKey } from "../../../../shared/lib/keyboard.ts";
import { filterSlashItems } from "../../model/slash-filter.ts";
import { type BodyHost, editBody } from "./body-host.tsx";
import { detectSlash, type SlashCommand } from "./floating-position.ts";
import type { SlashItem } from "./slash-items.ts";

/** 사람이 친 글이 아닌 트랜잭션의 표시. 넣은 글이 `/`로 끝나도 메뉴를 열지 않는다. */
export const NOT_TYPED = "montiNotTyped";

/** 맞는 항목이 없을 때 이만큼보다 더 치면 명령이 아니라 글로 본다. */
const MISSED_MAX = 2;

/** 손잡이의 `+`로 연 줄에서 찾는 글. `/` 없이 쳐도 찾는다. 커서가 그 줄을 떠나면 없다. */
function detectLine({ state }: Editor, line: number): SlashCommand | null {
	const { $from, empty } = state.selection;
	if (!empty || $from.parent.type.name !== "paragraph" || $from.start() !== line) return null;
	return { from: line, to: $from.end(), query: $from.parent.textContent.replace(/^\//, "") };
}

/** `/` 슬래시 메뉴의 상태와 글쇠. */
export function useSlashMenu(allItems: readonly SlashItem[], host: BodyHost) {
	const [command, setCommand] = useState<SlashCommand | null>(null);
	const [index, setIndex] = useState(0);
	const items = useMemo(() => (command ? filterSlashItems(allItems, command.query) : []), [allItems, command]);
	/** `+`로 연 줄의 글이 시작되는 자리. */
	const line = useRef<number | null>(null);
	/** 닫은 `/`의 자리. 그 명령을 떠날 때까지 다시 열지 않는다. */
	const closed = useRef<number | null>(null);

	const show = (next: SlashCommand | null) => {
		setCommand(next);
		setIndex(0);
	};
	const close = () => {
		closed.current = command?.from ?? null;
		line.current = null;
		setCommand(null);
	};
	const choose = (editor: Editor, item: SlashItem) => {
		if (!command) return;
		const { from, to } = command;
		line.current = null;
		setCommand(null);
		editBody(editor, (tr) => {
			if (to > from) closeHistory(tr).delete(from, to);
			item.edit?.(tr);
		});
		item.after?.(editor, host);
	};
	const move = (step: number) => setIndex((was) => (was + step + items.length) % items.length);

	/** 본문이 바뀔 때마다 부른다. 메뉴는 글을 칠 때만 열리고, 커서를 옮겨서는 열리지 않는다. */
	const track = (editor: Editor, tr: Transaction) => {
		if (!tr.docChanged && !tr.selectionSet) return;
		if (tr.getMeta(NOT_TYPED)) {
			// 넣은 글의 `/`는 이어서 글자를 쳐도 명령이 아니다.
			closed.current = detectSlash(editor.state)?.from ?? null;
			line.current = null;
			return show(null);
		}
		const lined = line.current === null ? null : detectLine(editor, line.current);
		if (!lined) line.current = null;
		const found = lined ?? detectSlash(editor.state);
		if (found?.from !== closed.current) closed.current = null;
		const typing = command !== null || lined !== null || (tr.docChanged && !isHistoryTransaction(tr));
		const missed =
			found && [...found.query].length > MISSED_MAX && filterSlashItems(allItems, found.query).length === 0;
		show(found && closed.current === null && typing && !missed ? found : null);
	};
	const onKeyDown = (editor: Editor | null, event: KeyboardEvent): boolean => {
		if (!command || !editor || isComposingKey(event)) return false;
		const chosen = items[index];
		if (event.key === "Escape") {
			markDialogEscapeHandled(event);
			close();
		} else if (!chosen) return false;
		else if (event.key === "ArrowDown") move(1);
		else if (event.key === "ArrowUp") move(-1);
		else if (event.key === "Enter") choose(editor, chosen);
		else return false;
		event.preventDefault();
		return true;
	};
	const live = useRef({ onKeyDown, track });
	live.current = { onKeyDown, track };

	return {
		command,
		items,
		index,
		setIndex,
		choose,
		close,
		/** 커서가 있는 빈 줄에서 `/` 없이 연다. */
		openLine: (editor: Editor) => {
			line.current = editor.state.selection.$from.start();
			show(detectLine(editor, line.current));
		},
		track: (editor: Editor, tr: Transaction) => live.current.track(editor, tr),
		handleKeyDown: (editor: Editor | null, event: KeyboardEvent) => live.current.onKeyDown(editor, event),
	};
}
