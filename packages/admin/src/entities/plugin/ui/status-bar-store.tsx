import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePref } from "../../../shared/settings/prefs.ts";
import { useOptionalAiDock } from "../../ai/api/ai-dock.tsx";
import { EntryReplacerProvider } from "../api/entry-replacer.tsx";
import {
	type ResolvedEditorView,
	type ResolvedStatusBarItem,
	resolveEditorViews,
	resolveStatusBarItems,
} from "../model/status-bar.ts";
import type { AdminPluginContext } from "../model/types.ts";
import type { AdminPluginEditorView, AdminStatusBarItem } from "../plugin.ts";
import { usePlugins } from "./plugins-provider.tsx";

// 앱 공통 상태 줄의 상태: 지금 화면이 알린 맥락 · 확인할 일 수, 그리고 우하단에 한 번에 하나만 여는 창(Monti · 확인할 일 ·
// 플러그인 팝업), 편집기 자리에 여는 플러그인의 전체 화면 모드. 화면이 바뀌어도 이 공급자는 그대로라 열린 팝업과 그 안의 입력이 남는다.

/** 우하단에 연 창. 플러그인 팝업은 `plugin:<플러그인 이름>:<항목 id>`다. */
export type StatusBarPopup = "monti" | "issues" | `plugin:${string}`;

/** 편집 화면이 알린 확인할 일. */
export interface StatusBarIssues {
	count: number;
	warning: boolean;
}

/** 상태 줄에 서는 플러그인 단추: 팝업을 열거나(`Popup`) 편집기 전체 화면 모드를 여닫는다(`Component`). */
export type StatusBarTool = ResolvedStatusBarItem<AdminStatusBarItem | AdminPluginEditorView>;

const OTHER: AdminPluginContext = { screen: "other" };

interface StatusBarState {
	context: AdminPluginContext;
	items: readonly StatusBarTool[];
	/** 지금 편집 화면에서 열 수 있는 전체 화면 모드. */
	editorViews: readonly ResolvedEditorView<AdminPluginEditorView>[];
	/** 열린 전체 화면 모드. */
	editorView: ResolvedEditorView<AdminPluginEditorView> | null;
	issues: StatusBarIssues | null;
	popup: StatusBarPopup | null;
	/** 현재 열린 팝업 인스턴스의 순번(같은 항목을 닫았다 다시 열 때 이전 인스턴스와 구분한다). */
	popupSeq: number;
	floatingBarOpen: boolean;
	startSlot: HTMLElement | null;
	issuesSlot: HTMLElement | null;
}

interface StatusBarActions {
	setContext: (context: AdminPluginContext) => void;
	setIssues: (issues: StatusBarIssues | null) => void;
	setFloatingBarOpen: (open: boolean) => void;
	/** 그 창을 열거나(다른 창은 닫힌다) 이미 열려 있으면 닫는다. */
	toggle: (popup: StatusBarPopup) => void;
	close: () => void;
	/** 전체 화면 모드를 열거나, 이미 열려 있으면 닫는다. 열면 우하단 창은 닫힌다. */
	toggleEditorView: (key: string) => void;
	closeEditorView: () => void;
	/** 지정한 팝업 인스턴스(키·순번)가 지금 열려 있을 때만 닫는다. */
	closeIf: (popup: StatusBarPopup, seq: number) => void;
	setStartSlot: (element: HTMLElement | null) => void;
	setIssuesSlot: (element: HTMLElement | null) => void;
}

const StateContext = createContext<StatusBarState | null>(null);
const ActionsContext = createContext<StatusBarActions | null>(null);

/** Monti 창이 열렸는지: 앱의 Monti 상태가 있으면 그것을, 없으면(화면 하나만 띄운 스토리) 이 공급자의 것을 쓴다. */
function useMontiOpen() {
	const ai = useOptionalAiDock();
	const [local, setLocal] = useState(false);
	const aiToggle = ai?.toggle;
	const aiClose = ai?.close;
	const toggle = useCallback(() => (aiToggle ? aiToggle() : setLocal((open) => !open)), [aiToggle]);
	const close = useCallback(() => (aiClose ? aiClose() : setLocal(false)), [aiClose]);
	return { open: ai ? ai.open : local, toggle, close };
}

/** 열린 창이 아직 설 수 있는지. 숨은 플러그인 항목이나 사라진 확인할 일의 창은 닫힌 것으로 본다. */
function stillShown(panel: StatusBarPopup | null, items: readonly StatusBarTool[], issues: StatusBarIssues | null) {
	if (panel === "issues") return issues !== null;
	return panel === null || items.some((item) => `plugin:${item.key}` === panel);
}

export function StatusBarProvider({ children }: { children: ReactNode }) {
	const plugins = usePlugins();
	const [prefs] = usePref("statusBarTools");
	const [context, setContext] = useState(OTHER);
	const [issues, setIssues] = useState<StatusBarIssues | null>(null);
	const [panel, setPanel] = useState<{ popup: StatusBarPopup; seq: number } | null>(null);
	const nextSeqRef = useRef(1);
	const [viewKey, setViewKey] = useState<string | null>(null);
	const [floatingBarOpen, setFloatingBarOpen] = useState(false);
	const [startSlot, setStartSlot] = useState<HTMLElement | null>(null);
	const [issuesSlot, setIssuesSlot] = useState<HTMLElement | null>(null);
	const monti = useMontiOpen();
	const items = useMemo(
		() => resolveStatusBarItems(plugins, context, prefs.order, prefs.hidden),
		[plugins, context, prefs.hidden, prefs.order],
	);
	const editorViews = useMemo(() => resolveEditorViews(plugins, context), [plugins, context]);
	const editorView = editorViews.find((view) => view.key === viewKey) ?? null;
	const shown = stillShown(panel?.popup ?? null, items, issues);

	// Monti 창이 열리면(⌘J 포함) 다른 창을 닫는다. 숨은 항목의 창도 닫아 다시 보여도 저절로 열리지 않게 한다.
	useEffect(() => {
		if (monti.open || !shown) setPanel(null);
	}, [monti.open, shown]);

	// 편집 화면을 떠나거나 조건이 거짓이 된 모드는 닫아, 다시 설 수 있게 되어도 저절로 열리지 않게 한다.
	useEffect(() => {
		if (editorView === null) setViewKey(null);
	}, [editorView]);

	const { toggle: toggleMonti, close: closeMonti } = monti;
	const actions = useMemo<StatusBarActions>(
		() => ({
			setContext,
			setIssues,
			setFloatingBarOpen,
			setStartSlot,
			setIssuesSlot,
			toggle: (popup) => {
				if (popup === "monti") return toggleMonti();
				closeMonti();
				setPanel((open) => (open?.popup === popup ? null : { popup, seq: nextSeqRef.current++ }));
			},
			close: () => {
				closeMonti();
				setPanel(null);
			},
			toggleEditorView: (key) => {
				closeMonti();
				setPanel(null);
				setViewKey((open) => (open === key ? null : key));
			},
			closeEditorView: () => setViewKey(null),
			closeIf: (target, seq) => {
				if (target === "monti") closeMonti();
				else setPanel((open) => (open?.popup === target && open.seq === seq ? null : open));
			},
		}),
		[toggleMonti, closeMonti],
	);
	const popup = monti.open ? "monti" : shown ? (panel?.popup ?? null) : null;
	const popupSeq = monti.open ? 0 : (panel?.seq ?? 0);
	const state = useMemo(
		() => ({
			context,
			items,
			editorViews,
			editorView,
			issues,
			popup,
			popupSeq,
			floatingBarOpen,
			startSlot,
			issuesSlot,
		}),
		[context, items, editorViews, editorView, issues, popup, popupSeq, floatingBarOpen, startSlot, issuesSlot],
	);
	return (
		<ActionsContext value={actions}>
			<StateContext value={state}>
				<EntryReplacerProvider>{children}</EntryReplacerProvider>
			</StateContext>
		</ActionsContext>
	);
}

/** 상태 줄의 상태. `StatusBarProvider` 안에서만 쓴다. */
export function useStatusBarState(): StatusBarState {
	const value = useContext(StateContext);
	if (value === null) throw new Error("StatusBarProvider 안에서만 쓸 수 있다");
	return value;
}

/** 상태 줄을 바꾸는 함수들(바뀌지 않는 참조). 공급자 밖이면 `null`이다. */
export function useOptionalStatusBarActions(): StatusBarActions | null {
	return useContext(ActionsContext);
}

/** 상태 줄을 바꾸는 함수들. `StatusBarProvider` 안에서만 쓴다. */
export function useStatusBarActions(): StatusBarActions {
	const value = useOptionalStatusBarActions();
	if (value === null) throw new Error("StatusBarProvider 안에서만 쓸 수 있다");
	return value;
}
