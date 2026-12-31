import type { Editor } from "@tiptap/react";
import { useLayoutEffect, useRef, useState } from "react";

/** 속성 창을 한 번 연 것. 닫는 순간 `isLive`가 거짓이 되므로, 창이 사라진 뒤나 다시 연 뒤에도 이 창에서 온 일은 가려진다. */
export interface EditSession {
	isLive: boolean;
}

/** 속성 창을 열고 닫는 상태. 닫혀 있으면 `session`이 `null`이다. */
export function useEditSession() {
	const [session, setSession] = useState<EditSession | null>(null);
	const current = useRef<EditSession | null>(null);
	const change = (next: EditSession | null) => {
		// 다시 그려지기를 기다리지 않고 곧바로 닫는다.
		if (current.current) current.current.isLive = false;
		current.current = next;
		setSession(next);
	};
	useLayoutEffect(
		() => () => {
			if (current.current) current.current.isLive = false;
		},
		[],
	);
	return { session, open: () => change({ isLive: true }), close: () => change(null) };
}

/** 창이 열린 동안 고른 자리가 바뀌면 그 순간 `onLeave`를 부른다. 고른 글자의 서식만 바뀐 것은 그대로 둔다. */
export function useSelectionLeave(editor: Editor, session: EditSession | null, onLeave: () => void) {
	const leave = useRef(onLeave);
	leave.current = onLeave;
	useLayoutEffect(() => {
		if (!session) return;
		const { from, to } = editor.state.selection;
		const check = () => {
			const { selection } = editor.state;
			if (selection.from !== from || selection.to !== to) leave.current();
		};
		editor.on("transaction", check);
		return () => {
			editor.off("transaction", check);
		};
	}, [editor, session]);
}
