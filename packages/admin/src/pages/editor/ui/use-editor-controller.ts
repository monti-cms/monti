import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Entry, EntryList } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { NEW_ENTRY, titleFieldKey } from "../../../entities/entry/model/entry.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { EditorDialogsProps } from "./editor-states.tsx";
import { useEditorActions } from "./use-editor-actions.ts";
import { useEditorData } from "./use-editor-data.ts";
import { useEditorSave } from "./use-editor-save.ts";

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
}

/** `EditorPage`와 `EntrySideEditor`가 공유하는 편집기 상태·데이터·저장·발행·대화창 묶음. */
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
}: UseEditorControllerInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const [versionState, setVersionState] = useState<{ key: string; mode: "draft" | "published" }>({
		key: "",
		mode: "draft",
	});
	const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
	const [actionPending, setActionPending] = useState(false);
	const [hasPendingUploads, setHasPendingUploads] = useState(false);
	const [creatingCount, setCreatingCount] = useState(0);
	const inFlightCreateRef = useRef<Set<string>>(new Set());

	const entryKey =
		id === NEW_ENTRY
			? `${collectionKey}:${id}:${locale ?? ""}:${template ?? ""}:${folder ?? ""}`
			: `${collectionKey}:${id}:${locale ?? ""}`;
	const versionKey = `${collectionKey}:${id}`;
	const version: "draft" | "published" = versionState.key === versionKey ? versionState.mode : "draft";
	const setVersion = (mode: "draft" | "published") => setVersionState({ key: versionKey, mode });
	const isPublishedView = version === "published";

	const data = useEditorData({
		collectionKey,
		entryId: id,
		locale,
		templateId: template,
		folderId: folder,
		version,
	});

	const save = useEditorSave({
		collectionKey,
		collection: data.collection,
		hasBody: data.hasBody,
		loadedEntry: data.loadedEntry,
		entryKey,
		readOnly: isPublishedView,
		pauseAutosave: actionPending,
		hasPendingUploads,
		autosaveDelayMs,
		onCreated: (newId, newLocale) => {
			onAllowNavigation?.();
			onOpenEntry({ id: newId, locale: newLocale, replace: true });
		},
		onOpenSettings,
	});

	/** 지금 나가면 잃는 것이 있는지: 저장하지 않은 글이나 올리는 중인 파일. */
	const losesWork = save.dirty || hasPendingUploads;
	useEffect(() => {
		onDirtyChange?.(losesWork);
	}, [onDirtyChange, losesWork]);

	useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

	const actions = useEditorActions({
		collection: data.collection,
		hasBody: data.hasBody,
		savedEntry: save.savedEntry,
		draft: save.draft,
		dirty: save.dirty,
		hasPendingUploads,
		actionPending,
		setActionPending,
		saveNow: save.saveNow,
		waitForIdleSave: save.waitForIdleSave,
		applySavedEntry: save.applySavedEntry,
		setMissingKeys: save.setMissingKeys,
		pushToast: save.pushToast,
		onOpenSettings,
		onSwitchToDraft: () => setVersion("draft"),
		onOpenEntry: (nextId, nextLocale) => {
			onAllowNavigation?.();
			onOpenEntry({ id: nextId, locale: nextLocale });
		},
		onBack: () => {
			onAllowNavigation?.();
			onBack();
		},
		onPreview,
	});

	const readyForCurrent =
		data.collection !== undefined &&
		save.draft !== null &&
		save.savedEntry !== null &&
		(save.initializedKey === entryKey ||
			(id === NEW_ENTRY &&
				data.loadedEntry !== undefined &&
				save.savedEntry.id !== NEW_ENTRY &&
				Boolean(save.initializedKey?.startsWith(`${collectionKey}:`))));

	const requestBack = () => {
		if (losesWork) setLeaveConfirmOpen(true);
		else onBack();
	};

	const dialogProps: EditorDialogsProps = {
		collection: data.collection,
		conflict: save.conflict,
		isSaving: save.isSaving,
		actionPending: actions.actionPending,
		leaveOpen: leaveConfirmOpen,
		leaveNote: save.dirty ? m.editor.leaveNote : m.editor.upload.leaveNote,
		unpublishOpen: actions.unpublishConfirmOpen,
		revertOpen: actions.revertConfirmOpen,
		trashOpen: actions.trashConfirmOpen,
		toast: save.toast,
		onConflictOpenChange: (open) => {
			if (!open) save.setConflict(null);
		},
		onLoadLatest: save.loadLatest,
		onKeepMine: () => void save.keepMine(),
		onLeaveOpenChange: setLeaveConfirmOpen,
		onConfirmLeave: () => {
			setLeaveConfirmOpen(false);
			onAllowNavigation?.();
			onBack();
		},
		onUnpublishOpenChange: actions.setUnpublishConfirmOpen,
		onConfirmUnpublish: () => void actions.unpublish(),
		onRevertOpenChange: actions.setRevertConfirmOpen,
		onConfirmRevert: () => void actions.confirmRevert(),
		onTrashOpenChange: actions.setTrashConfirmOpen,
		onConfirmTrash: () => void actions.executeTrash(),
	};

	/** 상단바와 글 설정 패널의 발행 버튼이 함께 쓰는 값. */
	const publishProps = {
		status: actions.status,
		hasPublished: actions.hasPublished,
		actionPending: actions.actionPending,
		onPublish: () => void actions.publish(),
		onRepublishNow: () => void actions.republishNow(),
		onUnpublish: () => actions.setUnpublishConfirmOpen(true),
		onRequestRevert: () => actions.setRevertConfirmOpen(true),
		onDuplicate: () => void actions.duplicate(),
		onRequestTrash: actions.requestTrash,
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
			const targetLocale = save.savedEntry?.locale ?? data.schema.locales[0] ?? "ko";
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
				save.pushToast(errorMessage(m, error), "danger");
				return null;
			} finally {
				inFlightCreateRef.current.delete(dedupKey);
				setCreatingCount((n) => Math.max(0, n - 1));
			}
		},
		[client, data.schema, m, queryClient, save],
	);

	const formProps = {
		titleKey: data.titleKey,
		missingKeys: isPublishedView ? [] : save.missingKeys,
		slugError: isPublishedView ? null : save.slugError,
		relationsByCollection: data.relationsByCollection,
		creatableCollections,
		creatingRelation: creatingCount > 0,
		onCreateRelation: isPublishedView ? undefined : createRelation,
		disabled: isPublishedView,
		onSlugChange: (next: string | null) => save.updateDraft((prev) => ({ ...prev, slug: next })),
		onFieldChange: (key: string, value: unknown) =>
			save.updateDraft((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } })),
	};

	return {
		version,
		// 발행본을 열면 초안 편집기가 사라지므로, 올리는 중인 파일이 있으면 기다리게 한다.
		setVersion: (mode: "draft" | "published") => {
			if (mode === "draft") return setVersion("draft");
			if (actions.holdForUploads()) return;
			data.forgetPublished();
			setVersion("published");
		},
		setUploading: setHasPendingUploads,
		isPublishedView,
		data,
		save,
		actions,
		readyForCurrent,
		requestBack,
		formProps,
		publishProps,
		dialogProps,
	};
}
