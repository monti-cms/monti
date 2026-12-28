import type { RouterHistory } from "@tanstack/react-router";
import { useLayoutEffect, useState } from "react";

/**
 * 화면에 놓여 있는 동안만 창에 붙는 히스토리. 화면이 실제로 놓일 때 그때의 주소로 만들고, 내려갈 때 `destroy()`한다. 렌더 중에 만들면
 * React가 버린 렌더(`StrictMode`)의 것까지 창에 남는다. 만들기 전에는 `null`이다. 다시 만들면 `key`가 바뀌므로, 히스토리를 처음에만
 * 받는 앱은 이 `key`로 새로 세운다.
 */
export function useConnectedHistory(create: () => RouterHistory): { history: RouterHistory; key: number } | null {
	const [connected, setConnected] = useState<{ history: RouterHistory; key: number } | null>(null);
	useLayoutEffect(() => {
		const history = create();
		setConnected((previous) => ({ history, key: (previous?.key ?? 0) + 1 }));
		return () => history.destroy();
	}, [create]);
	return connected;
}
