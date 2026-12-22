import { FloatingDock } from "@monti-cms/ui";
import { type ReactNode, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import type { AdminPluginContext } from "../model/types.ts";
import { StatusBarFloating } from "./status-bar-floating.tsx";
import {
	type StatusBarIssues,
	StatusBarProvider,
	useOptionalStatusBarActions,
	useStatusBarActions,
	useStatusBarState,
} from "./status-bar-store.tsx";
import { StatusBarView } from "./status-bar-view.tsx";

// 화면이 앱 공통 상태 줄에 꽂는 것: 맥락, 왼쪽 묶음, 확인할 일. 앱 틀(`AdminFrame`)이 상태 줄을 하나만 세우고,
// 화면 하나만 띄운 스토리처럼 바깥 상태 줄이 없으면 그 화면 아래에 상태 줄과 우하단 창 자리를 따로 세운다.

/** 화면 하나만 띄운 경우의 상태 줄 · 우하단 창 자리. */
function StandaloneStatusBar({ children }: { children: ReactNode }) {
	const { popup, sidePanelOpen, floatingBarOpen } = useStatusBarState();
	return (
		<div className="@container relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
			<div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
			<StatusBarView />
			<FloatingDock offsetSidePanel={sidePanelOpen} offsetFloatingBar={floatingBarOpen}>
				{popup === null ? null : <StatusBarFloating />}
			</FloatingDock>
		</div>
	);
}

/** 화면의 바깥: 앱 틀의 상태 줄이 있으면 그대로 두고, 없으면 상태 줄을 따로 세운다. */
export function StatusBarScope({ children }: { children: ReactNode }) {
	if (useOptionalStatusBarActions() !== null) return children;
	return (
		<StatusBarProvider>
			<StandaloneStatusBar>{children}</StandaloneStatusBar>
		</StatusBarProvider>
	);
}

/** 지금 화면의 맥락을 상태 줄 플러그인에 알린다. 초안은 고칠 때마다 새 값이 간다. */
export function useStatusBarContext(context: AdminPluginContext) {
	const { setContext } = useStatusBarActions();
	const { screen, collection, entryId, locale, draft } = context;
	const slug = draft?.slug;
	const fields = draft?.fields;
	const body = draft?.body;
	const hasDraft = draft !== undefined;
	useLayoutEffect(() => {
		setContext({
			screen,
			collection,
			entryId,
			locale,
			...(hasDraft ? { draft: { slug: slug ?? null, fields: fields ?? {}, body } } : {}),
		});
	}, [setContext, screen, collection, entryId, locale, hasDraft, slug, fields, body]);
}

/** 편집 화면의 확인할 일 수를 상태 줄에 알린다. `null`이거나 화면이 떠나면 단추와 열린 창이 사라진다. */
export function useStatusBarIssues(issues: StatusBarIssues | null) {
	const { setIssues } = useStatusBarActions();
	const count = issues?.count;
	const warning = issues?.warning;
	useLayoutEffect(() => {
		setIssues(count === undefined || warning === undefined ? null : { count, warning });
		return () => setIssues(null);
	}, [setIssues, count, warning]);
}

/** 오른쪽 보조 상세 패널이 열려 있는지 상태 줄 도크에 알린다. 열려 있으면 우하단 팝업이 옆으로 비켜 선다. */
export function useStatusBarSidePanel(open: boolean) {
	const { setSidePanelOpen } = useStatusBarActions();
	useLayoutEffect(() => {
		setSidePanelOpen(open);
		return () => setSidePanelOpen(false);
	}, [setSidePanelOpen, open]);
}

/** 일괄 작업 막대가 떠 있는지 상태 줄 도크에 알린다. 떠 있으면 우하단 팝업이 막대 위로 올라선다. */
export function useStatusBarFloatingBar(open: boolean) {
	const { setFloatingBarOpen } = useStatusBarActions();
	useLayoutEffect(() => {
		setFloatingBarOpen(open);
		return () => setFloatingBarOpen(false);
	}, [setFloatingBarOpen, open]);
}

/** 상태 줄 왼쪽 묶음(언어 메뉴)에 꽂는다. */
export function StatusBarStart({ children }: { children: ReactNode }) {
	const { startSlot } = useStatusBarState();
	return startSlot ? createPortal(children, startSlot) : null;
}

/** 열린 `확인할 일` 창의 본문에 꽂는다. 창이 닫혀 있으면 그리지 않는다. */
export function StatusBarIssuesContent({ children }: { children: ReactNode }) {
	const { issuesSlot } = useStatusBarState();
	return issuesSlot ? createPortal(children, issuesSlot) : null;
}
