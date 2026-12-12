import { useCallback, useEffect, useRef, useState } from "react";

/** 토스트가 떠 있는 시간(ms). */
const TOAST_MS = 2400;

/** 실행 버튼이 있는 토스트가 떠 있는 시간(ms): 누를 틈을 더 준다. */
const ACTION_TOAST_MS = 4500;

/** 토스트의 실행 버튼(실행 취소 · 열기). */
interface ToastAction {
	label: string;
	onClick: () => void;
}

/** 토스트 상태(메시지 + 선택적 실행 버튼). */
export interface ToastState {
	message: string;
	action?: ToastAction;
}

/** 잠깐 뜨는 완료 알림: 지금 상태와 띄우는 함수. 실행 버튼을 누르면 토스트를 닫고 그 일을 한다. */
export function useToast(): [ToastState | undefined, (message: string, action?: ToastAction) => void] {
	const [toast, setToast] = useState<ToastState | undefined>(undefined);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	const notify = useCallback((message: string, action?: ToastAction) => {
		const wrappedAction = action
			? {
					label: action.label,
					onClick: () => {
						clearTimeout(timer.current);
						setToast(undefined);
						action.onClick();
					},
				}
			: undefined;
		setToast({ message, action: wrappedAction });
		clearTimeout(timer.current);
		timer.current = setTimeout(() => setToast(undefined), action ? ACTION_TOAST_MS : TOAST_MS);
	}, []);
	return [toast, notify];
}
