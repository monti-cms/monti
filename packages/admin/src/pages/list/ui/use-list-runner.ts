import { useCallback, useEffect, useRef, useState } from "react";

export interface ToastNotice {
	message: string;
	undoIds?: string[];
}

export async function runPerEntry(ids: readonly string[], action: (id: string) => Promise<unknown>) {
	let ok = 0;
	let fail = 0;
	const succeeded: string[] = [];
	for (const id of ids) {
		try {
			await action(id);
			ok += 1;
			succeeded.push(id);
		} catch {
			fail += 1;
		}
	}
	return { ok, fail, succeeded };
}

/** 목록 화면의 쓰기 작업이 함께 쓰는 잠금(중복 클릭 차단)과 결과 토스트. 화면마다 한 번만 부른다. */
export function useListRunner() {
	const busyRef = useRef(false);
	const [pending, setPending] = useState(false);
	const [toast, setToast] = useState<ToastNotice | null>(null);
	const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const showToast = useCallback((message: string, undoIds?: string[]) => {
		setToast({ message, undoIds });
		if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		toastTimerRef.current = setTimeout(() => setToast(null), undoIds && undoIds.length > 0 ? 6000 : 3500);
	}, []);

	useEffect(
		() => () => {
			if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		},
		[],
	);

	const runLocked = useCallback(async (task: () => Promise<void>) => {
		if (busyRef.current) return;
		busyRef.current = true;
		setPending(true);
		try {
			await task();
		} finally {
			busyRef.current = false;
			setPending(false);
		}
	}, []);

	return { busyRef, pending, toast, showToast, runLocked };
}
