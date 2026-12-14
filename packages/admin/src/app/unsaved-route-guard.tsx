import { ConfirmDialog, EmptyState, MontiMotion, PageHeader, PageShell, StatusBar } from "@monti-cms/ui";
import { createBrowserHistory, useBlocker } from "@tanstack/react-router";
import { useCallback, useRef } from "react";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { useFrameControls } from "./admin-frame.tsx";

interface RouteLocationLike {
	pathname: string;
	search: Record<string, unknown>;
}

/**
 * 미저장 변경이 있는 편집 화면(`EditorPage` · `EntrySideEditor`)에서 사이드바 이동·다른 항목 전환·언어 변경 시
 * 라우터 차원에서 이탈 확인 대화창을 띄운다.
 */
export function useUnsavedRouteGuard(
	shouldBlockLocation?: (current: RouteLocationLike, next: RouteLocationLike) => boolean,
) {
	const m = useMessages();
	const dirtyRef = useRef(false);
	const bypassNextRef = useRef(false);

	const onDirtyChange = useCallback((dirty: boolean) => {
		dirtyRef.current = dirty;
	}, []);

	const onAllowNavigation = useCallback(() => {
		bypassNextRef.current = true;
	}, []);

	const blocker = useBlocker({
		shouldBlockFn: ({ current, next }) => {
			if (bypassNextRef.current) {
				bypassNextRef.current = false;
				return false;
			}
			if (!dirtyRef.current) return false;
			if (!shouldBlockLocation) return true;
			return shouldBlockLocation(
				{ pathname: current.pathname, search: current.search as Record<string, unknown> },
				{ pathname: next.pathname, search: next.search as Record<string, unknown> },
			);
		},
		enableBeforeUnload: () => dirtyRef.current,
		withResolver: true,
	});

	const dialog = (
		<ConfirmDialog
			open={blocker.status === "blocked"}
			onOpenChange={(open) => {
				if (!open) blocker.reset?.();
			}}
			title={m.editor.leaveTitle}
			description={m.editor.leaveNote}
			confirmLabel={m.editor.leaveConfirm}
			cancelLabel={m.cancel}
			danger
			onConfirm={() => {
				dirtyRef.current = false;
				blocker.proceed?.();
			}}
		/>
	);

	return { onDirtyChange, onAllowNavigation, dialog };
}

export function PagePlaceholder({ title }: { title: string }) {
	const frame = useFrameControls();
	return (
		<PageShell statusBar={<StatusBar assistant={frame.aiLauncher} />} header={<PageHeader title={title} />}>
			<div className="flex flex-1 items-center justify-center py-20">
				<EmptyState
					illustration={<MontiMotion state="puddle" size="xl" />}
					ground={false}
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
				ground={false}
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
