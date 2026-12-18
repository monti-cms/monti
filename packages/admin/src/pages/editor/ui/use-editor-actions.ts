import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Collection, Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { entryHasPublished, NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { type ConditionalFieldValue, type EditorDraft, validateForPublish } from "../model/editor-model.ts";

/** 누락된 필드 경로(`slug`, `title`, `source.url`)를 사람이 읽을 라벨로 바꾼다. */
function labelForMissing(collection: Collection, draft: EditorDraft, path: string, slugLabel: string): string {
	if (path === "slug") return slugLabel;
	const [head, sub] = path.split(".");
	const top = head ? collection.fields[head] : undefined;
	if (!sub) return top?.label ?? path;
	if (top?.type === "conditional") {
		const chosen = draft.fields[head] as ConditionalFieldValue | undefined;
		const subField = chosen ? top.options[chosen.option]?.fields[sub] : undefined;
		return subField?.label ?? sub;
	}
	return path;
}

export interface UseEditorActionsInput {
	collection: Collection | undefined;
	hasBody: boolean;
	savedEntry: Entry | null;
	draft: EditorDraft | null;
	dirty: boolean;
	/** 본문에 올리는 중인 파일이 있는지. 발행하거나 다른 글로 가면 그 파일이 글에서 빠지므로 끝난 뒤에 하게 한다. */
	hasPendingUploads: boolean;
	actionPending: boolean;
	setActionPending: (next: boolean) => void;
	saveNow: () => Promise<Entry | null>;
	waitForIdleSave: () => Promise<void>;
	applySavedEntry: (next: Entry, replaceDraft: boolean) => void;
	setMissingKeys: (keys: string[]) => void;
	pushToast: (message: string, tone?: "neutral" | "danger") => void;
	onOpenSettings: () => void;
	onSwitchToDraft: () => void;
	onOpenEntry: (id: string, locale?: string) => void;
	onBack: () => void;
	onPreview?: (entry: Entry) => void;
}

/** 발행 · 발행 취소 · 발행본 되돌리기 · 복제 · 휴지통 · 블로그 미리보기 작업을 담당한다. */
export function useEditorActions({
	collection,
	hasBody,
	savedEntry,
	draft,
	dirty,
	hasPendingUploads,
	actionPending,
	setActionPending,
	saveNow,
	waitForIdleSave,
	applySavedEntry,
	setMissingKeys,
	pushToast,
	onOpenSettings,
	onSwitchToDraft,
	onOpenEntry,
	onBack,
	onPreview,
}: UseEditorActionsInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();

	const [unpublishConfirmOpen, setUnpublishConfirmOpen] = useState(false);
	const [revertConfirmOpen, setRevertConfirmOpen] = useState(false);
	const [trashConfirmOpen, setTrashConfirmOpen] = useState(false);

	const status = savedEntry ? (savedEntry.locales[savedEntry.locale] ?? "draft") : "draft";
	const hasPublished = status === "published" || status === "changed";

	/** 올리는 중인 파일이 있으면 알리고 `true`를 돌려준다. */
	const holdForUploads = useCallback((): boolean => {
		if (hasPendingUploads) pushToast(m.editor.upload.wait, "danger");
		return hasPendingUploads;
	}, [hasPendingUploads, m, pushToast]);

	const ensureSaved = useCallback(async (): Promise<Entry | null> => {
		await waitForIdleSave();
		if (!savedEntry) return null;
		if (dirty || savedEntry.id === NEW_ENTRY) return saveNow();
		return savedEntry;
	}, [dirty, saveNow, savedEntry, waitForIdleSave]);

	/** 빠진 항목을 검사하고 저장한 뒤 발행한다. `publishedAt`을 주면 발행 시각을 그때로 바꾼다. */
	const runPublish = async (publishedAt?: string) => {
		if (actionPending || !collection || !draft || !savedEntry || holdForUploads()) return;
		const missing = validateForPublish(collection, draft);
		if (missing.length > 0) {
			setMissingKeys(missing);
			onOpenSettings();
			const labels = missing.map((key) => labelForMissing(collection, draft, key, m.editor.panel.slug));
			pushToast(m.editor.validationMissing(labels.join(", ")), "danger");
			return;
		}
		setActionPending(true);
		try {
			const ready = await ensureSaved();
			if (!ready) return;
			const published = await client.entries.publish({
				id: ready.id,
				locale: ready.locale,
				...(publishedAt === undefined ? {} : { published_at: publishedAt }),
			});
			applySavedEntry(published, false);
			pushToast(m.editor.published);
		} catch (error) {
			pushToast(errorMessage(m, error), "danger");
		} finally {
			setActionPending(false);
		}
	};
	const publish = () => runPublish();
	const republishNow = () => runPublish(new Date().toISOString());

	const unpublish = useCallback(async () => {
		if (actionPending || !savedEntry || savedEntry.id === NEW_ENTRY) return;
		setActionPending(true);
		try {
			await waitForIdleSave();
			const next = await client.entries.unpublish({ id: savedEntry.id, locale: savedEntry.locale });
			applySavedEntry(next, false);
			onSwitchToDraft();
			setUnpublishConfirmOpen(false);
			pushToast(m.list.unpublished);
		} catch (error) {
			pushToast(errorMessage(m, error), "danger");
		} finally {
			setActionPending(false);
		}
	}, [
		actionPending,
		applySavedEntry,
		client,
		m,
		onSwitchToDraft,
		pushToast,
		savedEntry,
		setActionPending,
		waitForIdleSave,
	]);

	const confirmRevert = useCallback(async () => {
		if (actionPending || !savedEntry || savedEntry.id === NEW_ENTRY) return;
		setActionPending(true);
		try {
			await waitForIdleSave();
			const latestDraft = await client.entries.get({ id: savedEntry.id, locale: savedEntry.locale, draft: true });
			const published = await client.entries.get({ id: savedEntry.id, locale: savedEntry.locale, draft: false });
			const updated = await client.entries.update({
				id: savedEntry.id,
				locale: savedEntry.locale,
				slug: published.slug,
				fields: published.fields,
				...(hasBody ? { body: published.body } : {}),
				expected_updated_at: latestDraft.updated_at.toISOString(),
			});
			if (!Array.isArray(updated)) {
				applySavedEntry(updated, true);
				onSwitchToDraft();
				setRevertConfirmOpen(false);
				pushToast(m.editor.revertedPublished);
			}
		} catch (error) {
			pushToast(errorMessage(m, error), "danger");
		} finally {
			setActionPending(false);
		}
	}, [
		actionPending,
		applySavedEntry,
		client,
		hasBody,
		m,
		onSwitchToDraft,
		pushToast,
		savedEntry,
		setActionPending,
		waitForIdleSave,
	]);

	const duplicate = useCallback(async () => {
		if (actionPending || !savedEntry || holdForUploads()) return;
		setActionPending(true);
		try {
			const ready = await ensureSaved();
			if (!ready) return;
			const copy = await client.entries.duplicate({ id: ready.id });
			void queryClient.invalidateQueries({ queryKey: entryQueries.all });
			pushToast(m.editor.more.duplicated);
			onOpenEntry(copy.id, copy.locale);
		} catch (error) {
			pushToast(errorMessage(m, error), "danger");
		} finally {
			setActionPending(false);
		}
	}, [
		actionPending,
		client,
		ensureSaved,
		holdForUploads,
		m,
		onOpenEntry,
		pushToast,
		queryClient,
		savedEntry,
		setActionPending,
	]);

	const executeTrash = useCallback(async () => {
		if (actionPending || !savedEntry || savedEntry.id === NEW_ENTRY) return;
		setActionPending(true);
		try {
			await waitForIdleSave();
			await client.trash.move({ id: savedEntry.id });
			void queryClient.invalidateQueries({ queryKey: entryQueries.all });
			setTrashConfirmOpen(false);
			onBack();
		} catch (error) {
			pushToast(errorMessage(m, error), "danger");
		} finally {
			setActionPending(false);
		}
	}, [actionPending, client, m, onBack, pushToast, queryClient, savedEntry, setActionPending, waitForIdleSave]);

	const requestTrash = useCallback(() => {
		if (actionPending || !savedEntry || savedEntry.id === NEW_ENTRY) return;
		if (entryHasPublished(savedEntry)) setTrashConfirmOpen(true);
		else void executeTrash();
	}, [actionPending, executeTrash, savedEntry]);

	const preview = useCallback(async () => {
		if (!onPreview || actionPending || !savedEntry) return;
		setActionPending(true);
		try {
			const ready = await ensureSaved();
			if (ready) onPreview(ready);
		} finally {
			setActionPending(false);
		}
	}, [actionPending, ensureSaved, onPreview, savedEntry, setActionPending]);

	return {
		status,
		hasPublished,
		actionPending,
		unpublishConfirmOpen,
		setUnpublishConfirmOpen,
		revertConfirmOpen,
		setRevertConfirmOpen,
		trashConfirmOpen,
		setTrashConfirmOpen,
		holdForUploads,
		publish,
		republishNow,
		unpublish,
		confirmRevert,
		duplicate,
		requestTrash,
		executeTrash,
		preview,
	};
}
