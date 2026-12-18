import type { Transaction } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import { type Editor, useEditorState } from "@tiptap/react";
import { useEffect, useState } from "react";
import { caretBlock, findBlock } from "./block-spots.ts";
import { useCanvas } from "./body-host.tsx";
import { isFloating } from "./use-dismiss.ts";

/** 포인터가 가리키는 것. 각주처럼 손잡이를 두지 않는 곳이면 `pos`가 없다. */
interface Pointed {
	pos: number | null;
}

/** 포인터가 가리키는 블록. 블록 사이나 본문 밖 여백에서는 같은 높이의 블록이고, 그것도 없으면 `undefined`다. */
function pointedAt({ view }: Editor, { target, clientY }: PointerEvent): Pointed | undefined {
	const root = view.dom;
	if (target instanceof Node && target !== root && root.contains(target)) {
		return { pos: findBlock(view, (element) => element.contains(target)) };
	}
	const pos = findBlock(view, (element) => {
		const { top, bottom } = element.getBoundingClientRect();
		return top <= clientY && clientY < bottom;
	});
	return pos === null ? undefined : { pos };
}

/** 본문이나 본문에서 띄운 것에 초점이 있는지. 처음 열었을 때처럼 아직 쓰지 않는 본문에는 손잡이를 띄우지 않는다. */
function useWriting(editor: Editor): boolean {
	const [writing, setWriting] = useState(editor.isFocused);
	useEffect(() => {
		const onFocusIn = ({ target }: FocusEvent) =>
			setWriting(isFloating(target) || editor.view.dom.contains(target as Node | null));
		document.addEventListener("focusin", onFocusIn);
		return () => document.removeEventListener("focusin", onFocusIn);
	}, [editor]);
	return writing;
}

/**
 * 손잡이를 붙일 블록의 자리. 포인터가 가리키는 블록, 없으면 커서가 있는 블록이다. `hold`로 붙잡으면(메뉴를 열거나 끄는 동안) 포인터가
 * 떠나도 바뀌지 않는다.
 */
export function useBlockTarget(editor: Editor) {
	const [pointed, setPointed] = useState<Pointed | null>(null);
	const [held, setHeld] = useState<number | null>(null);
	const writing = useWriting(editor);
	const { caret, cells } = useEditorState({
		editor,
		selector: ({ editor: now }) => ({
			caret: caretBlock(now.state),
			cells: now.state.selection instanceof CellSelection && now.state.selection.ranges.length > 1,
		}),
	});
	const canvas = useCanvas(editor);
	useEffect(() => {
		if (!canvas) return;
		const onMove = (event: Event) => {
			const next = pointedAt(editor, event as PointerEvent);
			if (next) setPointed((was) => (was?.pos === next.pos ? was : next));
		};
		const onLeave = (event: Event) => {
			if (!isFloating((event as PointerEvent).relatedTarget)) setPointed(null);
		};
		const onTransaction = ({ transaction }: { transaction: Transaction }) => {
			if (transaction.docChanged || transaction.selectionSet) setPointed(null);
			if (transaction.docChanged) setHeld(null);
		};
		canvas.addEventListener("pointermove", onMove);
		canvas.addEventListener("pointerleave", onLeave);
		editor.on("transaction", onTransaction);
		return () => {
			canvas.removeEventListener("pointermove", onMove);
			canvas.removeEventListener("pointerleave", onLeave);
			editor.off("transaction", onTransaction);
		};
	}, [editor, canvas]);
	const free = pointed ? pointed.pos : writing ? caret : null;
	const pos = cells ? null : (held ?? free);
	return { pos, hold: (on: boolean) => setHeld(on ? pos : null) };
}
