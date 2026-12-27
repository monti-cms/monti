import { AiChatPanel, FloatingPanel } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useEscapeKey } from "../../../shared/lib/use-escape-key.ts";
import { usePluginApi } from "../api/plugin-api.ts";
import { PluginErrorBoundary } from "./plugin-error-boundary.tsx";
import { useStatusBarActions, useStatusBarState } from "./status-bar-store.tsx";

// 상태 줄 단추가 연 우하단 창 하나: Monti 창, 확인할 일, 플러그인 팝업.

/** 화면 위에 열린 대화상자 · 메뉴 · 선택 목록 · 팝오버. 이것들이 Escape를 먼저 받는다. */
const OPEN_OVERLAY =
	'[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot="popover-content"]';

/** 열린 창(Monti 창 포함)은 Escape로 닫는다. 위에 열린 다른 창이 있으면 그 창이 먼저 닫히고, 아래 화면은 다음 Escape부터 받는다. */
function useEscapeToClose(active: boolean, close: () => void) {
	useEscapeKey(
		active,
		(event) => {
			if (document.body.querySelector(OPEN_OVERLAY)) return;
			event.preventDefault();
			close();
		},
		{ capture: true },
	);
}

/** 열린 창. 아무것도 열려 있지 않으면 `null`이다. 플러그인 팝업은 맥락이 바뀌어도 새로 마운트되지 않는다. */
export function StatusBarFloating() {
	const m = useMessages();
	const api = usePluginApi();
	const { popup, popupSeq, items, context, issues } = useStatusBarState();
	const { toggle, close, closeIf, setIssuesSlot } = useStatusBarActions();
	useEscapeToClose(popup !== null, close);
	if (popup === "monti") {
		const { title, emptyTitle, emptyDescription } = m.statusBar.assistant;
		return (
			<AiChatPanel
				title={title}
				emptyTitle={emptyTitle}
				emptyDescription={emptyDescription}
				empty
				onClose={() => toggle("monti")}
			/>
		);
	}
	if (popup === "issues" && issues !== null) {
		return (
			<FloatingPanel
				surface="floating"
				height="auto"
				title={m.statusBar.issues}
				closeLabel={m.statusBar.close}
				onClose={close}
			>
				<div ref={setIssuesSlot} className="contents" />
			</FloatingPanel>
		);
	}
	const open = items.find((item) => `plugin:${item.key}` === popup);
	if (!open || !("Popup" in open.item)) return null;
	const { Popup } = open.item;
	const target = `plugin:${open.key}` as const;
	const closeOwn = () => closeIf(target, popupSeq);
	return (
		<FloatingPanel
			key={open.key}
			surface="floating"
			height="auto"
			title={open.label}
			closeLabel={m.statusBar.close}
			onClose={closeOwn}
		>
			<PluginErrorBoundary key={open.key}>
				<Popup context={context} api={api} onClose={closeOwn} />
			</PluginErrorBoundary>
		</FloatingPanel>
	);
}
