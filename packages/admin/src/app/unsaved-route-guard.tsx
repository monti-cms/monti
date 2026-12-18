import { EmptyState, MontiMotion, PageHeader, PageShell, StatusBar } from "@monti-cms/ui";
import { createBrowserHistory, useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { LeaveCheck, LeaveGuard } from "../pages/editor/index.ts";
import { useFrameControls } from "./admin-frame.tsx";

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

export function PagePlaceholder({ title }: { title: string }) {
	const frame = useFrameControls();
	return (
		<PageShell statusBar={<StatusBar assistant={frame.aiLauncher} />} header={<PageHeader title={title} />}>
			<div className="flex flex-1 items-center justify-center py-20">
				<EmptyState
					illustration={<MontiMotion state="puddle" size="xl" />}
					title="준비 중"
					description="곧 만나볼 수 있어요."
				/>
			</div>
		</PageShell>
	);
}

export function StandalonePlaceholder({ title }: { title: string }) {
	return (
		<div className="flex flex-1 items-center justify-center py-20">
			<EmptyState
				illustration={<MontiMotion state="puddle" size="xl" />}
				title={title}
				description="곧 만나볼 수 있어요."
			/>
		</div>
	);
}

/**
 * 호스트 페이지 쿼리(`?scenario=extreme`)와 해시 내부 쿼리(`#/c/posts?page=2`)가 충돌하지 않는 해시 히스토리.
 * 기본 `createHashHistory`는 해시 뒤에 호스트 `location.search`를 이어 붙여 `?page=2?scenario=extreme`로 깨뜨린다.
 */
export function createAdminHashHistory() {
	return createBrowserHistory({
		parseLocation: () => {
			const raw = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "/";
			const href = raw.startsWith("/") ? raw : `/${raw}`;
			const queryIndex = href.indexOf("?");
			const pathname = queryIndex === -1 ? href : href.slice(0, queryIndex) || "/";
			const search = queryIndex === -1 ? "" : href.slice(queryIndex);
			const state = (window.history.state ?? { __TSR_index: 0, key: "init", __TSR_key: "init" }) as {
				__TSR_index: number;
				key?: string;
				__TSR_key?: string;
			};
			return { href, pathname, search, hash: "", state };
		},
		createHref: (href) => `${window.location.pathname}${window.location.search}#${href}`,
	});
}
