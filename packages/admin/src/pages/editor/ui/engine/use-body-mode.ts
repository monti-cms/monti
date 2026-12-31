import type { Editor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { BodyMode } from "../../../../shared/lib/editor-body.ts";
import { isComposingKey } from "../../../../shared/lib/keyboard.ts";
import { runIsolated } from "../../../../shared/lib/run-isolated.ts";
import { selectedProse } from "./body-edit.ts";

// 본문에서 고르기를 기다리는 상태(`EditorBodySession.mode`)의 수명. 문서가 조금이라도 바뀌면 쥐고 있던 자리가 어긋나므로 바로 끝낸다.

/** 고른 글자로 확정한다. 확정할 글자가 없으면 그대로 기다린다. */
export type ConfirmProse = () => void;

/** 고르기를 기다리는 상태와 그것을 여닫는 일. `blocked`(읽기 전용 · 번역 블록을 잇는 중)면 시작하지 않고, 열려 있던 것도 끝낸다. */
export function useBodyMode(editor: Editor | null, blocked: boolean) {
	const [mode, setMode] = useState<BodyMode | null>(null);
	/** 다시 그려지기 전에도 맞는 지금 상태. */
	const live = useRef<BodyMode | null>(null);
	const isBlocked = useRef(blocked);
	isBlocked.current = blocked;

	const actions = useMemo(() => {
		const end = () => {
			const ended = live.current;
			live.current = null;
			setMode(null);
			return ended;
		};
		const cancel = () => {
			const ended = end();
			if (ended) runIsolated(() => ended.onCancel?.());
		};
		return {
			end,
			cancel,
			start: (next: BodyMode) => {
				if (isBlocked.current || !editor || editor.isDestroyed) return;
				cancel();
				live.current = next;
				setMode(next);
			},
			/** 문서를 바꾸지 않고 그만두고 본문으로 돌아간다. */
			leave: () => {
				cancel();
				editor?.commands.focus(undefined, { scrollIntoView: false });
			},
			confirm: () => {
				const picking = live.current;
				const range = editor && !editor.isDestroyed ? selectedProse(editor.state) : null;
				if (picking?.kind !== "pick-prose" || !range) return;
				end();
				runIsolated(() => picking.onPick(range));
			},
		};
	}, [editor]);

	useLayoutEffect(() => {
		if (blocked) actions.cancel();
	}, [blocked, actions]);
	useLayoutEffect(() => () => actions.cancel(), [actions]);
	useCancelOnChange(editor, mode, actions.cancel);
	useModeKeys(editor, mode, actions);
	useProsePress(editor, mode, actions.confirm);
	return { mode, ...actions };
}

/** 문서가 바뀌면(친 글자 · 붙여넣기 · 되돌리기 · 플러그인) 그 변경은 두고 상태만 끝낸다. */
function useCancelOnChange(editor: Editor | null, mode: BodyMode | null, cancel: () => void) {
	useLayoutEffect(() => {
		if (!editor || mode === null) return;
		const { doc } = editor.state;
		const follow = () => {
			if (editor.state.doc !== doc) cancel();
		};
		editor.on("transaction", follow);
		return () => {
			editor.off("transaction", follow);
		};
	}, [editor, mode, cancel]);
}

/**
 * Escape는 그만두고, 글자를 고르는 중 본문에서 누른 Enter는 고른 글자로 확정한다. 본문보다 먼저(capture) 받아 Enter가 문단을 가르지 않게
 * 한다. 조합 중인 Enter는 확정하지도 본문에 넘기지도 않는다.
 */
function useModeKeys(
	editor: Editor | null,
	mode: BodyMode | null,
	{ leave, confirm }: { leave: () => void; confirm: ConfirmProse },
) {
	useEffect(() => {
		if (!editor || mode === null) return;
		const onKey = (event: KeyboardEvent) => {
			const isPick =
				event.key === "Enter" && mode.kind === "pick-prose" && editor.view.dom.contains(event.target as Node | null);
			if (event.defaultPrevented || (event.key !== "Escape" && !isPick)) return;
			const isComposing = isComposingKey(event);
			if (isComposing && !isPick) return;
			event.stopPropagation();
			if (isComposing) return;
			event.preventDefault();
			if (isPick) confirm();
			else leave();
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [editor, mode, leave, confirm]);
}

/** 본문에서 누르기 시작한 마우스를 떼면(끌기 · 두 번 누르기) 그때 고른 글자로 확정한다. */
function useProsePress(editor: Editor | null, mode: BodyMode | null, confirm: ConfirmProse) {
	useEffect(() => {
		if (!editor || mode?.kind !== "pick-prose") return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const onDown = ({ target, button }: MouseEvent) => {
			if (button !== 0 || !editor.view.dom.contains(target as Node | null)) return;
			// 브라우저가 고른 자리를 다 알린 뒤에 읽는다.
			const onUp = () => {
				timer = setTimeout(confirm, 0);
			};
			window.addEventListener("mouseup", onUp, { once: true, capture: true });
		};
		window.addEventListener("mousedown", onDown, true);
		return () => {
			clearTimeout(timer);
			window.removeEventListener("mousedown", onDown, true);
		};
	}, [editor, mode, confirm]);
}
