import { Button } from "@monti-cms/ui";
import type { ReactNode } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { usePluginApi } from "../api/plugin-api.ts";
import { PluginErrorBoundary } from "./plugin-error-boundary.tsx";
import { useStatusBarActions, useStatusBarState } from "./status-bar-store.tsx";
import { useViewFocus } from "./use-view-focus.ts";

// 편집기 자리에 여는 플러그인의 전체 화면 모드. 열려 있는 동안 편집기는 숨겨 두어 되돌리기 이력과 스크롤 · 올리는 중인 파일이 남는다.

/** `children`은 편집기다. 글이나 언어를 옮겨 편집기가 새로 마운트되어도 열린 모드는 그대로 새 맥락을 받는다. */
export function EditorViewHost({ children }: { children: ReactNode }) {
	const m = useMessages();
	const api = usePluginApi();
	const { context, editorView } = useStatusBarState();
	const { closeEditorView } = useStatusBarActions();
	const View = editorView?.item.Component;
	const viewRef = useViewFocus(editorView?.key);
	return (
		<>
			<div className={View ? "hidden" : "contents"}>{children}</div>
			<div ref={viewRef} className="contents">
				{View ? (
					<PluginErrorBoundary
						key={editorView.key}
						fullPage
						exit={
							<Button variant="quiet" onClick={closeEditorView}>
								{m.editor.backToDraft}
							</Button>
						}
					>
						<View context={context} api={api} onClose={closeEditorView} />
					</PluginErrorBoundary>
				) : null}
			</div>
		</>
	);
}
