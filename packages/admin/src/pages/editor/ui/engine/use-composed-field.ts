import { type ChangeEvent, type CompositionEvent, useEffect, useRef, useState } from "react";

type TextField = HTMLInputElement | HTMLTextAreaElement;

/**
 * 블록 속성 하나를 고치는 칸(설명 · 대체 텍스트 · 파일 이름 · 코드 언어)의 값. 친 글자는 이 칸이 들고 있으면서 `onCommit`으로 넘긴다.
 *
 * 칸의 값을 노드 속성으로 바로 주면 글자마다 한 박자 늦게 돌아온 옛 값으로 칸이 다시 쓰이고, 그때마다 한글 조합이 끊긴다(`ㅎㅏㄴ`).
 * 그래서 조합하는 동안에는 넘기지도, 밖에서 바뀐 값을 받지도 않고, 조합이 끝나면 한 번에 넘긴다. 되돌리기처럼 밖에서 바뀐 값은 따라간다.
 */
export function useComposedField(value: string, onCommit: (next: string) => void) {
	const [draft, setDraft] = useState(value);
	const composing = useRef(false);
	/** 마지막으로 넘기거나 받은 값. 조합이 끝날 때 브라우저가 같은 값을 두 번 알려도 한 번만 넘긴다. */
	const known = useRef(value);
	useEffect(() => {
		known.current = value;
		if (!composing.current) setDraft(value);
	}, [value]);

	const take = (next: string) => {
		setDraft(next);
		if (composing.current || next === known.current) return;
		known.current = next;
		onCommit(next);
	};
	return {
		value: draft,
		onChange: (event: ChangeEvent<TextField>) => take(event.target.value),
		onCompositionStart: () => {
			composing.current = true;
		},
		onCompositionEnd: (event: CompositionEvent<TextField>) => {
			composing.current = false;
			take(event.currentTarget.value);
		},
	};
}
