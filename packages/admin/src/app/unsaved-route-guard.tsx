import { useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { LeaveCheck, LeaveGuard } from "../shared/lib/leave-guard.ts";

interface RouteLocationLike {
	/** 맞는 라우트의 경로 틀(`/settings/$tab`). 맞는 라우트가 없으면 `undefined`. */
	fullPath: string | undefined;
	pathname: string;
	search: Record<string, unknown>;
}

type RouteMoveTest = (current: RouteLocationLike, next: RouteLocationLike) => boolean;

interface BlockerLocation {
	routeId: string;
	fullPath: string;
	pathname: string;
	search: object;
}

const placeOf = ({ routeId, fullPath, pathname, search }: BlockerLocation): RouteLocationLike => ({
	fullPath: routeId === "__notFound__" ? undefined : fullPath,
	pathname,
	search: search as Record<string, unknown>,
});

/**
 * 편집 화면(`EditorPage` · `EntrySideEditor`)을 연 라우트에서 사이드바 이동 · 다른 항목 전환 · 언어 변경 · 새로고침 전에
 * 편집기에 나가도 되는지 묻는다. 묻는 창은 편집기의 확인 창 하나다. `filter`가 거짓인 이동은 묻지 않고, `isWithin`이 참인 이동은
 * 화면을 떠나지 않는 이동(`within`)으로 묻는다.
 */
export function useUnsavedRouteGuard(filter?: RouteMoveTest, isWithin?: RouteMoveTest) {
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
			// `setDirty(false); api.navigate(...)`처럼 같은 틱에 상태를 내리고 이동할 때 커밋된 최신 상태를 본다.
			await Promise.resolve();
			const check = watched.current;
			const [from, to] = [placeOf(current), placeOf(next)];
			const scope = isWithin?.(from, to) ? "within" : "leave";
			if (!check?.losesWork(scope)) return false;
			if (filter && !filter(from, to)) return false;
			return !(await check.confirmLeave(scope));
		},
		enableBeforeUnload: () => watched.current?.losesWork() ?? false,
	});

	return { guard };
}
