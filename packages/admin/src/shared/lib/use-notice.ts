import { useEffect, useMemo, useState } from "react";

export interface Notice<T> {
	message: string;
	/** 되돌리기에 넘길 값. 있으면 되돌리기 버튼이 붙는다. */
	undo?: T;
}

export interface NoticeState<T> {
	notice: Notice<T> | null;
	show: (message: string, undo?: T) => void;
	/** 되돌리기가 붙은 알림이 떠 있으면 덮지 않고, 그 알림(과 뒤이은 결과)이 닫힌 뒤에 보인다. */
	showAfterUndo: (message: string) => void;
	dismiss: () => void;
}

/** 쓰기 결과 알림 하나와 그 타이머. 보이는 시간은 처음 준 값을 쓴다. 새 알림은 앞의 것을 덮고, 언마운트될 때 타이머를 지운다. */
export function useNotice<T>({ plainMs, undoMs }: { plainMs: number; undoMs: number }): NoticeState<T> {
	const [notice, setNotice] = useState<Notice<T> | null>(null);
	const [actions] = useState(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let undoable = false;
		const waiting: string[] = [];

		const show = (message: string, undo?: T) => {
			clearTimeout(timer);
			undoable = undo !== undefined;
			setNotice({ message, undo });
			timer = setTimeout(dismiss, undoable ? undoMs : plainMs);
		};
		const dismiss = () => {
			clearTimeout(timer);
			undoable = false;
			const next = waiting.shift();
			if (next === undefined) setNotice(null);
			else show(next);
		};
		const showAfterUndo = (message: string) => {
			if (undoable) waiting.push(message);
			else show(message);
		};
		return { show, showAfterUndo, dismiss, stop: () => clearTimeout(timer) };
	});

	useEffect(() => actions.stop, [actions]);

	const { show, showAfterUndo, dismiss } = actions;
	return useMemo(() => ({ notice, show, showAfterUndo, dismiss }), [notice, show, showAfterUndo, dismiss]);
}
