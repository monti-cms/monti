import { useMemo, useState } from "react";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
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

	const confirmation = useTranslationStatus({ translation, session, pushToast });
	const { status } = confirmation;
	const locales = useLocaleActions({ entry, session, leaveCheck: ctrl.leaveCheck, onOpenEntry, pushToast });
	const jump = useSourceJump({
		status,
		titleKey: data.titleKey,
		titleIn: data.hasBody ? "pane" : "form",
		openSettings,
	});
	const draftBody = state?.draft.body;
	const draftBlockIds = useMemo(() => blockIdSet(draftBody), [draftBody]);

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
		cursor: cursor !== null && draftBlockIds.has(cursor.id) ? cursor : null,
		setCursor,
		draftBlockIds,
		locales,
		jump,
	};
}
