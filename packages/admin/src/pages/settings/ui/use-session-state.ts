import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState, useSyncExternalStore } from "react";
import { sessionEpochOf } from "../../../entities/session/api/queries.ts";

/**
 * 로그인 세션 하나에 딸린 화면 상태. 로그아웃하거나 다시 로그인하면 처음 값으로 돌아가 이전 세션에서 적던 것이 남지 않는다. 화면을 다시
 * 세우지 않으므로 떠나는 동안 조회가 다시 나가지 않는다. `start`는 렌더마다 같은 값이어야 한다.
 */
export function useSessionState<T>(start: T): { epoch: number; value: T; update: (change: (prev: T) => T) => void } {
	const queryClient = useQueryClient();
	const subscribe = useCallback(
		(listener: () => void) => queryClient.getQueryCache().subscribe(listener),
		[queryClient],
	);
	const read = () => sessionEpochOf(queryClient);
	const epoch = useSyncExternalStore(subscribe, read, read);
	const [held, setHeld] = useState({ epoch, value: start });
	const update = useCallback(
		(change: (prev: T) => T) =>
			setHeld((prev) => {
				const now = sessionEpochOf(queryClient);
				return { epoch: now, value: change(prev.epoch === now ? prev.value : start) };
			}),
		[queryClient, start],
	);
	return { epoch, value: held.epoch === epoch ? held.value : start, update };
}
