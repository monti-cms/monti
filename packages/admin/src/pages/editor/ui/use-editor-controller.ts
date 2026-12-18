import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Entry, EntryList } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { entryHasPublished, titleFieldKey } from "../../../entities/entry/model/entry.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { EditorDraft } from "../model/editor-model.ts";
import { isBusy, isDirty, isNewEntry, losesWork } from "../model/editor-session.ts";
import type { EditorDialogsProps } from "./editor-states.tsx";
import { type EditorToast, noticeText } from "./notice-text.ts";
import { useEditorData } from "./use-editor-data.ts";
import { useEditorSession } from "./use-editor-session.ts";

export interface UseEditorControllerInput {
	collectionKey: string;
	id: string;
	locale?: string;
	template?: string;
	folder?: string;
	autosaveDelayMs: number;
	onBack: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	onOpenSettings: () => void;
	onPreview?: (entry: Entry) => void;
	onDirtyChange?: (dirty: boolean) => void;
	onAllowNavigation?: () => void;
	/** 새 글이 첫 저장으로 글이 되었다. 주소가 그 글로 바뀌어도 같은 세션을 잇게 한다. */
	adopt: (entry: Entry) => void;
	pushToast: (toast: Omit<EditorToast, "id">) => void;
}

/** `EditorPage`와 `EntrySideEditor`의 안쪽(글 하나)이 공유하는 데이터 · 편집 세션 · 보기 · 대화창 묶음. */
export function useEditorController({
	collectionKey,
	id,
	locale,
	template,
	folder,
	autosaveDelayMs,
	onBack,
	onOpenEntry,
	onOpenSettings,
	onPreview,
	onDirtyChange,
	onAllowNavigation,
	adopt,
	pushToast,
}: UseEditorControllerInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const [version, setVersionState] = useState<"draft" | "published">("draft");
	const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
	const [unpublishConfirmOpen, setUnpublishConfirmOpen] = useState(false);
	const [revertConfirmOpen, setRevertConfirmOpen] = useState(false);
	const [trashConfirmOpen, setTrashConfirmOpen] = useState(false);
	const [creatingCount, setCreatingCount] = useState(0);
	const inFlightCreateRef = useRef<Set<string>>(new Set());
	const isPublishedView = version === "published";

	const data = useEditorData({
		collectionKey,
		entryId: id,
		locale,
		templateId: template,
		folderId: folder,
		version,
	});

	const { session, state } = useEditorSession({
		collectionKey,
		collection: data.collection,
		hasBody: data.hasBody,
		loadedEntry: data.loadedEntry,
		autosaveDelayMs,
		handlers: {
			created: (entry) => {
				adopt(entry);
				onAllowNavigation?.();
				onOpenEntry({ id: entry.id, locale: entry.locale, replace: true });
			},
			openSettings: onOpenSettings,
			notice: (notice, current) => {
				if (data.collection) pushToast(noticeText(m, notice, data.collection, current.draft));
			},
		},
	});

	/** 지금 나가면 잃는 것이 있는지: 저장하지 않은 글이나 올리는 중인 파일. */
	const losing = state !== null && losesWork(state);
	useEffect(() => {
		onDirtyChange?.(losing);
	}, [onDirtyChange, losing]);

	useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

	/** 발행본 보기에 들어가면 자동 저장을 멈추고, 초안으로 돌아오면 다시 건다. */
	const showDraft = () => {
		setVersionState("draft");
		session?.resumeAutosave();
	};
	// 발행본을 열면 초안 편집기가 사라지므로, 올리는 중인 파일이 있으면 기다리게 한다.
	const setVersion = (mode: "draft" | "published") => {
		if (mode === "draft") return showDraft();
		if (!session || session.holdForUploads()) return;
		data.forgetPublished();
		session.pauseAutosave();
		setVersionState("published");
	};

	const requestBack = () => {
		if (session?.losesWork()) setLeaveConfirmOpen(true);
		else onBack();
	};

	const executeTrash = async () => {
		if (!(await session?.trash())) return;
		setTrashConfirmOpen(false);
		onAllowNavigation?.();
		onBack();
	};

	const busy = state !== null && isBusy(state);
	const status = state ? (state.entry.locales[state.entry.locale] ?? "draft") : "draft";

	const dialogProps: EditorDialogsProps = {
		collection: data.collection,
		conflict: state?.conflict ?? null,
		isSaving: state?.sending ?? false,
		actionPending: busy,
		leaveOpen: leaveConfirmOpen,
		leaveNote: state && isDirty(state) ? m.editor.leaveNote : m.editor.upload.leaveNote,
		unpublishOpen: unpublishConfirmOpen,
		revertOpen: revertConfirmOpen,
		trashOpen: trashConfirmOpen,
		onConflictOpenChange: (open) => {
			if (!open) session?.closeConflict();
		},
		onLoadLatest: () => session?.loadLatest(),
		onKeepMine: () => void session?.keepMine(),
		onLeaveOpenChange: setLeaveConfirmOpen,
		onConfirmLeave: () => {
			setLeaveConfirmOpen(false);
			session?.discard();
			onAllowNavigation?.();
			onBack();
		},
		onUnpublishOpenChange: setUnpublishConfirmOpen,
		onConfirmUnpublish: async () => {
			if (!(await session?.unpublish())) return;
			showDraft();
			setUnpublishConfirmOpen(false);
		},
		onRevertOpenChange: setRevertConfirmOpen,
		onConfirmRevert: async () => {
			if (!(await session?.revert())) return;
			showDraft();
			setRevertConfirmOpen(false);
		},
		onTrashOpenChange: setTrashConfirmOpen,
		onConfirmTrash: () => void executeTrash(),
	};

	/** 상단바와 글 설정 패널의 발행 버튼이 함께 쓰는 값. */
	const publishProps = {
		status,
		hasPublished: status === "published" || status === "changed",
		actionPending: busy,
		onPublish: () => void session?.publish(),
		onRepublishNow: () => void session?.publish(new Date().toISOString()),
		onUnpublish: () => setUnpublishConfirmOpen(true),
		onRequestRevert: () => setRevertConfirmOpen(true),
		onDuplicate: async () => {
			const copy = await session?.duplicate();
			if (!copy) return;
			onAllowNavigation?.();
			onOpenEntry({ id: copy.id, locale: copy.locale });
		},
		onRequestTrash: () => {
			if (!state || busy || isNewEntry(state)) return;
			if (entryHasPublished(state.entry)) setTrashConfirmOpen(true);
			else void executeTrash();
		},
	};

	const preview = async () => {
		if (!onPreview) return;
		const ready = await session?.preview();
		if (ready) onPreview(ready);
	};

	const creatableCollections = useMemo(() => {
		const set = new Set<string>();
		for (const [key, col] of Object.entries(data.schema?.collections ?? {})) {
			if (!col.body) set.add(key);
		}
		return set;
	}, [data.schema]);

	const createRelation = useCallback(
		async (targetCollection: string, name: string): Promise<string | null> => {
			if (!data.schema) return null;
			const trimmed = name.trim();
			if (!trimmed) return null;
			const dedupKey = `${targetCollection}:${trimmed.toLowerCase()}`;
			if (inFlightCreateRef.current.has(dedupKey)) return null;
			inFlightCreateRef.current.add(dedupKey);
			setCreatingCount((n) => n + 1);
			const targetLocale = session?.getState().entry.locale ?? data.schema.locales[0] ?? "ko";
			const targetTitleKey = titleFieldKey({ schema: data.schema }, targetCollection);
			try {
				const created = await client.entries.create({
					collection: targetCollection,
					locale: targetLocale,
					slug: null,
					folder_id: null,
					fields: { [targetTitleKey]: trimmed },
				});
				queryClient.setQueryData<EntryList>(
					entryQueries.list(client, { collection: targetCollection, draft: true, limit: 200, offset: 0 }).queryKey,
					(prev) => (prev ? { ...prev, items: [created, ...prev.items], total: prev.total + 1 } : prev),
				);
				void queryClient.invalidateQueries({ queryKey: entryQueries.all });
				return created.id;
			} catch (error) {
				pushToast({ message: errorMessage(m, error), tone: "danger" });
				return null;
			} finally {
				inFlightCreateRef.current.delete(dedupKey);
				setCreatingCount((n) => Math.max(0, n - 1));
			}
		},
		[client, data.schema, m, queryClient, session, pushToast],
	);

	const edit = (update: (draft: EditorDraft) => EditorDraft) => session?.edit(update);

	const formProps = {
		titleKey: data.titleKey,
		missingKeys: isPublishedView ? [] : (state?.missing ?? []),
		slugError: !isPublishedView && state?.slugTaken ? m.editor.validationSlugDuplicate : null,
		relationsByCollection: data.relationsByCollection,
		creatableCollections,
		creatingRelation: creatingCount > 0,
		onCreateRelation: isPublishedView ? undefined : createRelation,
		disabled: isPublishedView,
		onSlugChange: (next: string | null) => edit((prev) => ({ ...prev, slug: next })),
		onFieldChange: (key: string, value: unknown) =>
			edit((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } })),
	};

	return {
		version,
		setVersion,
		isPublishedView,
		data,
		session,
		state,
		edit,
		preview,
		requestBack,
		formProps,
		publishProps,
		dialogProps,
	};
}
