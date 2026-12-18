import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface Notice<T> {
	message: string;
	/** 되돌리기에 넘길 값. 있으면 되돌리기 버튼이 붙는다. */
	undo?: T;
}

export interface NoticeState<T> {
	notice: Notice<T> | null;
	show: (message: string, undo?: T) => void;
	dismiss: () => void;
}

/** 쓰기 결과 알림 하나와 그 타이머. 새 알림은 앞의 것을 덮고, 언마운트될 때 타이머를 지운다. */
export function useNotice<T>({ plainMs, undoMs }: { plainMs: number; undoMs: number }): NoticeState<T> {
	const [notice, setNotice] = useState<Notice<T> | null>(null);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const clearTimer = useCallback(() => {
		if (timerRef.current) clearTimeout(timerRef.current);
		timerRef.current = null;
	}, []);

	const show = useCallback(
		(message: string, undo?: T) => {
			clearTimer();
			setNotice({ message, undo });
			timerRef.current = setTimeout(() => setNotice(null), undo === undefined ? plainMs : undoMs);
		},
		[clearTimer, plainMs, undoMs],
	);

	const dismiss = useCallback(() => {
		clearTimer();
		setNotice(null);
	}, [clearTimer]);

	useEffect(() => clearTimer, [clearTimer]);

	return useMemo(() => ({ notice, show, dismiss }), [notice, show, dismiss]);
}
