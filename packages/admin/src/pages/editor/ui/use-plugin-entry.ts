import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { useBodyInserter } from "../../../entities/plugin/api/body-inserter.tsx";
import { useEntryReplacer } from "../../../entities/plugin/api/entry-replacer.tsx";
import { useStatusBarActions, useStatusBarState } from "../../../entities/plugin/ui/status-bar-store.tsx";
import type { EditorSession } from "./editor-session.ts";
import type { BodyEditorHandle } from "./engine/use-body-handle.ts";

// 플러그인이 편집 중인 글에 닿는 길: `api.replaceEntry` · `api.insertBodyBlocks`의 처리기와, 전체 화면 모드가 열린 동안의 자동 저장 멈춤.

/** 열린 글의 세션을 플러그인에 잇는다. 글이 바뀌거나 모드가 열리면 초안 보기로 돌아온다. */
export function usePluginEntry(
	session: EditorSession | null,
	showDraft: () => void,
	options?: {
		bodyEditorRef?: RefObject<BodyEditorHandle | null>;
		canInsertBody?: boolean;
		/** 지금 편집 화면의 이름. 다른 이름으로 온 본문 삽입은 떠난 글의 것이라 받지 않는다. */
		editorSessionId?: string;
	},
) {
	const replacer = useEntryReplacer();
	const inserter = useBodyInserter();
	const viewOpen = useStatusBarState().editorView !== null;
	const { closeEditorView } = useStatusBarActions();
	const latestShowDraft = useRef(showDraft);
	useLayoutEffect(() => {
		latestShowDraft.current = showDraft;
	});
	const bodyEditorRef = options?.bodyEditorRef;
	const canInsertBody = options?.canInsertBody ?? false;
	const editorSessionId = options?.editorSessionId;

	useLayoutEffect(() => {
		if (!inserter || !bodyEditorRef || !canInsertBody || viewOpen) return;
		inserter.current = (blocks, { editorSessionId: wanted = editorSessionId } = {}) =>
			wanted === editorSessionId && (bodyEditorRef.current?.insertBlocks(blocks) ?? false);
		return () => {
			inserter.current = null;
		};
	}, [inserter, bodyEditorRef, canInsertBody, viewOpen, editorSessionId]);

	useLayoutEffect(() => {
		if (!session || !replacer) return;
		let here = true;
		replacer.current = async (write) => {
			const entry = await session.replaceEntry(write);
			// 기다리는 사이 다른 글로 옮겼으면 그 글의 보기를 건드리지 않는다.
			if (here) {
				closeEditorView();
				latestShowDraft.current();
			}
			return entry;
		};
		return () => {
			here = false;
			replacer.current = null;
		};
	}, [session, replacer, closeEditorView]);

	useEffect(() => {
		if (!session || !viewOpen) return;
		latestShowDraft.current();
		session.pauseAutosave();
		return () => session.resumeAutosave();
	}, [session, viewOpen]);
}
