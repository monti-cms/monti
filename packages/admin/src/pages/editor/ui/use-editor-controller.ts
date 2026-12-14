import { useEffect, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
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
	const [versionState, setVersionState] = useState<{ key: string; mode: "draft" | "published" }>({
		key: "",
		mode: "draft",
	});
	const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
	const [actionPending, setActionPending] = useState(false);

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
		autosaveDelayMs,
		onCreated: (newId, newLocale) => {
			onAllowNavigation?.();
			onOpenEntry({ id: newId, locale: newLocale, replace: true });
		},
		onOpenSettings,
	});

	useEffect(() => {
		onDirtyChange?.(save.dirty);
	}, [onDirtyChange, save.dirty]);

	useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

	const actions = useEditorActions({
		collection: data.collection,
		hasBody: data.hasBody,
		savedEntry: save.savedEntry,
		draft: save.draft,
		dirty: save.dirty,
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
				save.savedEntry.id !== NEW_ENTRY &&
				Boolean(save.initializedKey?.startsWith(`${collectionKey}:`))));

	const requestBack = () => {
		if (save.dirty) setLeaveConfirmOpen(true);
		else onBack();
	};

	const dialogProps: EditorDialogsProps = {
		collection: data.collection,
		conflict: save.conflict,
		isSaving: save.isSaving,
		actionPending: actions.actionPending,
		leaveOpen: leaveConfirmOpen,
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

	const formProps = {
		missingKeys: isPublishedView ? [] : save.missingKeys,
		slugError: isPublishedView ? null : save.slugError,
		relationsByCollection: data.relationsByCollection,
		mediaById: data.mediaById,
		disabled: isPublishedView,
		onSlugChange: (next: string | null) => save.updateDraft((prev) => ({ ...prev, slug: next })),
		onFieldChange: (key: string, value: unknown) =>
			save.updateDraft((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } })),
	};

	return {
		version,
		setVersion,
		isPublishedView,
		data,
		save,
		actions,
		readyForCurrent,
		requestBack,
		formProps,
		dialogProps,
	};
}
