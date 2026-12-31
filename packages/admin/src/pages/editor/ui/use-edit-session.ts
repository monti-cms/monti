import type { Editor } from "@tiptap/react";
import { useLayoutEffect, useRef, useState } from "react";
import { useOutsidePress } from "./engine/use-dismiss.ts";

/** 속성 창을 한 번 연 것. */
export interface EditSession {
	/** 이 창에서 온 일을 받아도 되는지. 닫거나 연 때와 고른 자리가 달라진 순간부터, 창이 아직 그려져 있어도 거짓이다. */
	isLive: () => boolean;
}

/** 지금 고른 자리들. 표 칸은 여러 자리를 함께 고른다. */
const placeOf = ({ state }: Editor) =>
	state.selection.ranges.map(({ $from, $to }) => `${$from.pos}-${$to.pos}`).join(" ");

/**
 * 속성 창을 열고 닫는 상태. 닫혀 있으면 `session`이 `null`이다. 창은 연 때 고른 자리에 묶여, 자리가 바뀌면 닫힌다. 고른 글자의 서식만 바뀐
 * 것은 그대로 둔다.
 */
export function useEditSession(editor: Editor) {
	const [session, setSession] = useState<EditSession | null>(null);
	/** 다시 그려지기를 기다리지 않고 지금 열린 것을 끝낸다. */
	const end = useRef(() => {});
	const close = () => {
		end.current();
		setSession(null);
	};
	const open = () => {
		end.current();
		const opened = placeOf(editor);
		let ended = false;
		const isLive = () => !ended && placeOf(editor) === opened;
		const follow = () => {
			if (!isLive()) close();
		};
		end.current = () => {
			ended = true;
			editor.off("transaction", follow);
		};
		editor.on("transaction", follow);
		setSession({ isLive });
	};
	useLayoutEffect(() => () => end.current(), []);
	// 본문 밖을 누르면 창을 띄운 도구가 사라진다. 그것이 그려지기 전에 끝낸다.
	useOutsidePress(editor.view.dom, true, close);
	return { session, open, close };
}
