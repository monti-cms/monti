import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { blockIdSet, blockLinksOf, blocksById, NO_LINKS, type SourceUnit } from "../model/translation-model.ts";
import { type BlockPlaceholder, hasBlockContent, linkableUnitIds } from "../model/translation-skeleton.ts";
import type { BodyEditorHandle } from "./engine/use-body-handle.ts";
import type { CursorBlock } from "./engine/use-cursor-block.ts";
import type { EditorToast } from "./notice-text.ts";
import type { useEditorController } from "./use-editor-controller.ts";
import { useLocaleActions } from "./use-locale-actions.ts";
import { usePendingPairs } from "./use-pending-pairs.ts";
import { useSourceJump } from "./use-source-jump.ts";
import { useTranslationStatus } from "./use-translation-status.ts";

interface UseEditorTranslationInput {
	ctrl: ReturnType<typeof useEditorController>;
	openSettings: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	pushToast: (toast: Omit<EditorToast, "id">) => void;
	/** 원문 블록을 그대로 넣을 본문 편집기. 본문이 없는 글에는 없다. */
	bodyEditorRef?: RefObject<BodyEditorHandle | null>;
}

export type EditorTranslation = ReturnType<typeof useEditorTranslation>;

/** 다국어 글의 언어 관리와 원문 확인. 단일 언어 사이트와 아직 저장하지 않은 새 글에서는 `entry`가 없고 아무것도 읽지 않는다. */
export function useEditorTranslation({
	ctrl,
	openSettings,
	onOpenEntry,
	pushToast,
	bodyEditorRef,
}: UseEditorTranslationInput) {
	const { data, session, state } = ctrl;
	const { blocks } = useSiteBlocks();
	const siteLocales = data.schema?.locales ?? [];
	const entry = siteLocales.length > 1 && state && state.entry.id !== NEW_ENTRY ? state.entry : null;
	const translation = entry && entry.locale !== entry.source_locale ? entry : null;
	const [cursor, setCursor] = useState<CursorBlock | null>(null);
	const [titleFocused, setTitleFocused] = useState(false);
	const [linkingSourceId, setLinkingSourceId] = useState<string | null>(null);

	const confirmation = useTranslationStatus({ translation, session, pushToast });
	const { status, confirmBlock, confirmBlocks } = confirmation;
	const locales = useLocaleActions({
		entry,
		hasBody: data.hasBody,
		session,
		leaveCheck: ctrl.leaveCheck,
		onOpenEntry,
		pushToast,
	});
	const jump = useSourceJump({
		status,
		titleKey: data.titleKey,
		titleIn: data.hasBody ? "pane" : "form",
		openSettings,
	});
	/** 원문 블록에 이어진 번역 블록. 원문 글이면 비었고, 번역 글에서 아직 읽지 못했으면 `null`이다. */
	const isTranslation = translation !== null;
	const blockLinks = useMemo(
		() => (isTranslation ? (status ? blockLinksOf(status) : null) : NO_LINKS),
		[isTranslation, status],
	);
	const draftBody = state?.draft.body;
	const draftBlockIds = useMemo(() => blockIdSet(draftBody), [draftBody]);
	/** 연결할 수 있는 번역 블록: 컨테이너와 구분선을 뺀 말단 블록. */
	const linkableBlockIds = useMemo(() => linkableUnitIds(draftBody, blocks), [draftBody, blocks]);
	const pending = usePendingPairs({
		translation,
		status,
		draftBlockIds,
		savedBody: state?.entry.body,
		confirmBlocks,
	});
	const { pendingTargetOf, takePending, restorePending } = pending;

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
			// `연결`은 왼쪽 자리에서 눌림 상태를 갖는 단 하나의 단추다(앞에는 `원문 그대로 넣기`가 설 수 있다).
			'[data-slot="source-block-margin"] button[aria-pressed]:not([disabled])',
		);
		if (action?.isConnected) action.focus();
	}, [linkingSourceId, blockOf]);
	const toggleLinking = useCallback(
		(sourceId: string) => setLinkingSourceId((prev) => (prev === sourceId ? null : sourceId)),
		[],
	);
	const pickLinkTarget = useCallback(
		(targetBlockId: string) => {
			if (linkingSourceId === null || !linkableBlockIds.has(targetBlockId)) return;
			const sourceId = linkingSourceId;
			setLinkingSourceId(null);
			confirmBlock(sourceId, { link: targetBlockId });
		},
		[linkingSourceId, linkableBlockIds, confirmBlock],
	);

	/** 원문 블록을 번역 본문에 그대로 넣는다: 이어진(또는 비워 둔) 번역 블록은 덮어쓰고, 없으면 `afterBlockId` 뒤에 새로 넣고 잇는다. */
	const copyBlock = (unit: SourceUnit, afterBlockId?: string) => {
		const linked = unit.link !== undefined && draftBlockIds.has(unit.link) ? unit.link : undefined;
		const targetId = linked ?? pendingTargetOf(unit.id);
		let slot: BlockPlaceholder | undefined;
		const put = bodyEditorRef?.current?.putSourceBlock({ block: unit.block, targetId, afterBlockId }, () =>
			undoOverwrite(unit.id, targetId ?? "", slot),
		);
		if (!put) return;
		slot = takePending(put);
		void confirmBlock(unit.id, { link: put }, { saveFirst: true });
	};

	/** 덮어쓴 것을 되돌렸다: 되돌린 본문을 저장하고 확인 기록을 지운다. 비워 둔 자리(`slot`)였으면 원문 자리 표시도 되살린다. */
	const undoOverwrite = async (sourceId: string, targetId: string, slot: BlockPlaceholder | undefined) => {
		const block = blocksById(session?.getState().draft.body?.blocks ?? []).get(targetId);
		const emptied = block !== undefined && !hasBlockContent(block);
		const cleared = await confirmBlock(sourceId, null, { saveFirst: true });
		if (cleared && slot && emptied) restorePending(targetId, slot);
	};

	// 발행본 보기로 전환하면 클릭 연결 모드를 깔끔히 해제한다.
	useEffect(() => {
		if (ctrl.isPublishedView) setLinkingSourceId(null);
	}, [ctrl.isPublishedView]);

	// 클릭 연결 모드에서 Esc는 연결 없이 빠져나오고, 본문 커서가 놓인 블록에서 Enter는 그 블록과 잇는다. 본문보다 먼저(capture) 받아
	// Enter가 문단을 가르거나 Esc가 본문 초점을 빼지 않게 한다.
	useEffect(() => {
		if (linkingSourceId === null) return;
		const onKey = (event: KeyboardEvent) => {
			if (isComposingKey(event) || event.defaultPrevented) return;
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
		schema: data.schema,
		entry,
		isTranslation,
		blockLinks,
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
		linkableBlockIds,
		pendingPairs: pending.pendingPairs,
		/** 비어 있는 동안 원문을 보일 번역 블록. 발행본 보기에는 없다. */
		placeholders: ctrl.isPublishedView ? undefined : pending.placeholders,
		pendingTargetOf,
		copyBlock,
		locales,
		jump,
	};
}
