import { useCallback, useMemo, useRef, useState } from "react";

export interface WriteLock {
	/** 쓰기가 진행 중인지. 버튼을 끄는 데 쓴다. */
	pending: boolean;
	/** 잠겨 있지 않으면 `task`를 잠근 채 실행하고 `true`를, 잠겨 있으면 실행하지 않고 `false`를 돌려준다. */
	run: (task: () => Promise<void>) => Promise<boolean>;
}

/** 쓰기 요청의 중복 클릭을 막는 잠금. 같은 프레임 안의 연타는 state가 아니라 ref로 막는다. */
export function useWriteLock(): WriteLock {
	const busyRef = useRef(false);
	const [pending, setPending] = useState(false);
	const run = useCallback(async (task: () => Promise<void>) => {
		if (busyRef.current) return false;
		busyRef.current = true;
		setPending(true);
		try {
			await task();
			return true;
		} finally {
			busyRef.current = false;
			setPending(false);
		}
	}, []);
	return useMemo(() => ({ pending, run }), [pending, run]);
}
