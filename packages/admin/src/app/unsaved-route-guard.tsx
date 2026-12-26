import { useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { LeaveCheck, LeaveGuard } from "../shared/lib/leave-guard.ts";

interface RouteLocationLike {
	pathname: string;
	search: Record<string, unknown>;
}

/**
 * 편집 화면(`EditorPage` · `EntrySideEditor`)을 연 라우트에서 사이드바 이동 · 다른 항목 전환 · 언어 변경 · 새로고침 전에
 * 편집기에 나가도 되는지 묻는다. 묻는 창은 편집기의 확인 창 하나다. `filter`가 거짓인 이동은 묻지 않는다.
 */
export function useUnsavedRouteGuard(filter?: (current: RouteLocationLike, next: RouteLocationLike) => boolean) {
	const watched = useRef<LeaveCheck | null>(null);
	const [guard] = useState<LeaveGuard>(() => ({
		watch: (check) => {
			watched.current = check;
			return () => {
				if (watched.current === check) watched.current = null;
			};
		},
	}));

	useBlocker({
		shouldBlockFn: async ({ current, next }) => {
			const check = watched.current;
			if (!check?.losesWork()) return false;
			const from = { pathname: current.pathname, search: current.search as Record<string, unknown> };
			const to = { pathname: next.pathname, search: next.search as Record<string, unknown> };
			if (filter && !filter(from, to)) return false;
			return !(await check.confirmLeave());
		},
		enableBeforeUnload: () => watched.current?.losesWork() ?? false,
	});

	return { guard };
}
