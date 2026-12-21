import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { blockIdSet } from "../model/translation-model.ts";
import type { CursorBlock } from "./engine/use-cursor-block.ts";
import type { EditorToast } from "./notice-text.ts";
import type { useEditorController } from "./use-editor-controller.ts";
import { useLocaleActions } from "./use-locale-actions.ts";
import { useSourceJump } from "./use-source-jump.ts";
import { useTranslationStatus } from "./use-translation-status.ts";

interface UseEditorTranslationInput {
	ctrl: ReturnType<typeof useEditorController>;
	openSettings: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	pushToast: (toast: Omit<EditorToast, "id">) => void;
}

export type EditorTranslation = ReturnType<typeof useEditorTranslation>;

/** 다국어 글의 언어 관리와 원문 확인. 단일 언어 사이트와 아직 저장하지 않은 새 글에서는 `entry`가 없고 아무것도 읽지 않는다. */
export function useEditorTranslation({ ctrl, openSettings, onOpenEntry, pushToast }: UseEditorTranslationInput) {
	const { data, session, state } = ctrl;
	const siteLocales = data.schema?.locales ?? [];
	const entry = siteLocales.length > 1 && state && state.entry.id !== NEW_ENTRY ? state.entry : null;
	const translation = entry && entry.locale !== entry.source_locale ? entry : null;
	const [cursor, setCursor] = useState<CursorBlock | null>(null);
	const [titleFocused, setTitleFocused] = useState(false);
	const [linkingSourceId, setLinkingSourceId] = useState<string | null>(null);

	const confirmation = useTranslationStatus({ translation, session, pushToast });
	const { status, confirmBlock } = confirmation;
	const locales = useLocaleActions({ entry, session, leaveCheck: ctrl.leaveCheck, onOpenEntry, pushToast });
	const jump = useSourceJump({
		status,
		titleKey: data.titleKey,
		titleIn: data.hasBody ? "pane" : "form",
		openSettings,
	});
	const draftBody = state?.draft.body;
	const draftBlockIds = useMemo(() => blockIdSet(draftBody), [draftBody]);

	const activeCursor = cursor !== null && draftBlockIds.has(cursor.id) ? cursor : null;

	// 막대(`취소` · 막대에서 누른 Esc)로 빠져나오면 막대가 사라지며 초점이 BODY로 빠지지 않게, 잇기를 시작한 원문 블록의 `연결`로 돌려준다.
	const focusBackRef = useRef<string | null>(null);
	const cancelLinking = useCallback(() => {
		const active = document.activeElement;
		const fromBar = active === null || active === document.body || active.closest('[data-slot="mode-bar"]') !== null;
		focusBackRef.current = fromBar ? linkingSourceId : null;
		setLinkingSourceId(null);
	}, [linkingSourceId]);
	const blockOf = jump.blockOf;
	useLayoutEffect(() => {
		const sourceId = focusBackRef.current;
		if (linkingSourceId !== null || sourceId === null) return;
		focusBackRef.current = null;
		const action = blockOf(sourceId)?.querySelector<HTMLElement>(
			'[data-slot="source-block-margin"] button:not([disabled])',
		);
		if (action?.isConnected) action.focus();
	}, [linkingSourceId, blockOf]);
	const toggleLinking = useCallback(
		(sourceId: string) => setLinkingSourceId((prev) => (prev === sourceId ? null : sourceId)),
		[],
	);
	const pickLinkTarget = useCallback(
		(targetBlockId: string) => {
			if (linkingSourceId === null || !draftBlockIds.has(targetBlockId)) return;
			const sourceId = linkingSourceId;
			setLinkingSourceId(null);
			confirmBlock(sourceId, { link: targetBlockId });
		},
		[linkingSourceId, draftBlockIds, confirmBlock],
	);

	// 발행본 보기로 전환하면 클릭 연결 모드를 깔끔히 해제한다.
	useEffect(() => {
		if (ctrl.isPublishedView) setLinkingSourceId(null);
	}, [ctrl.isPublishedView]);

	// 클릭 연결 모드에서 Esc는 연결 없이 빠져나오고, 본문 커서가 놓인 블록에서 Enter는 그 블록과 잇는다. 본문보다 먼저(capture) 받아
	// Enter가 문단을 가르거나 Esc가 본문 초점을 빼지 않게 한다.
	useEffect(() => {
		if (linkingSourceId === null) return;
		const onKey = (event: KeyboardEvent) => {
			if (isComposingKey(event)) return;
			const inBody = event.target instanceof Element && event.target.closest(".ProseMirror") !== null;
			if (event.key === "Escape") cancelLinking();
			else if (event.key === "Enter" && inBody && activeCursor !== null) pickLinkTarget(activeCursor.id);
			else return;
			event.preventDefault();
			event.stopPropagation();
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [linkingSourceId, activeCursor, pickLinkTarget, cancelLinking]);

	return {
		...confirmation,
		entry,
		isTranslation: translation !== null,
		siteLocales,
		/** 발행본 보기: 원문은 읽을 수 있고 쓰는 도구만 없다. */
		readOnly: ctrl.isPublishedView,
		actionPending: ctrl.actionPending,
		titleKey: data.titleKey,
		fields: data.collection?.fields ?? {},
		relationsByCollection: data.relationsByCollection,
		/** 커서가 있는 번역 블록. 편집기가 만들었을 뿐 글에 아직 없는 빈 줄은 이을 수 없다. */
		cursor: activeCursor,
		setCursor,
		titleFocused,
		setTitleFocused,
		/** 클릭 연결 모드에서 연결 대상을 고르는 중인 원문 블록 id. */
		linkingSourceId: ctrl.isPublishedView ? null : linkingSourceId,
		toggleLinking,
		cancelLinking,
		pickLinkTarget,
		removedBlocks: status?.removed_blocks ?? [],
		draftBlockIds,
		locales,
		jump,
	};
}
