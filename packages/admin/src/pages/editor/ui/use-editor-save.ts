import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Collection, Doc, Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import {
	type ConflictDiff,
	diffConflict,
	draftFromEntry,
	type EditorDraft,
	isDraftDirty,
} from "../model/editor-model.ts";

export interface EditorToast {
	id: number;
	message: string;
	tone: "neutral" | "danger";
}

export interface ConflictState {
	latestEntry: Entry;
	diff: ConflictDiff;
}

export interface UseEditorSaveInput {
	collectionKey: string;
	collection: Collection | undefined;
	hasBody: boolean;
	loadedEntry: Entry | undefined;
	entryKey: string;
	readOnly: boolean;
	autosaveDelayMs: number;
	onCreated: (id: string, locale: string) => void;
	onOpenSettings: () => void;
}

/** 초안 상태, 직렬화된 저장 큐(자동 저장 + 단축키), `CONFLICT` 구분 및 해결을 관리한다. */
export function useEditorSave({
	collectionKey,
	collection,
	hasBody,
	loadedEntry,
	entryKey,
	readOnly,
	autosaveDelayMs,
	onCreated,
	onOpenSettings,
}: UseEditorSaveInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();

	const [savedEntry, setSavedEntry] = useState<Entry | null>(null);
	const [baseDraft, setBaseDraft] = useState<EditorDraft | null>(null);
	const [draft, setDraft] = useState<EditorDraft | null>(null);
	const [docVersion, setDocVersion] = useState(0);
	const [editTick, setEditTick] = useState(0);
	const [isSaving, setIsSaving] = useState(false);
	const [conflict, setConflict] = useState<ConflictState | null>(null);
	const [slugError, setSlugError] = useState<string | null>(null);
	const [missingKeys, setMissingKeys] = useState<string[]>([]);
	const [toast, setToast] = useState<EditorToast | null>(null);
	const [justCreatedId, setJustCreatedId] = useState<string | null>(null);

	const initKeyRef = useRef<string | null>(null);
	const savedEntryRef = useRef<Entry | null>(null);
	const baseDraftRef = useRef<EditorDraft | null>(null);
	const draftRef = useRef<EditorDraft | null>(null);
	const inFlightRef = useRef<Promise<Entry | null> | null>(null);
	const followUpRef = useRef(false);
	const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	savedEntryRef.current = savedEntry;
	baseDraftRef.current = baseDraft;
	draftRef.current = draft;

	const pushToast = useCallback((message: string, tone: "neutral" | "danger" = "neutral") => {
		setToast({ id: Date.now() + Math.random(), message, tone });
	}, []);

	useEffect(() => {
		if (!loadedEntry) return;
		if (initKeyRef.current === entryKey) return;
		if (justCreatedId && loadedEntry.id === justCreatedId) {
			initKeyRef.current = entryKey;
			return;
		}
		initKeyRef.current = entryKey;
		const snap = draftFromEntry(loadedEntry, hasBody);
		setSavedEntry(loadedEntry);
		setBaseDraft(snap);
		setDraft(structuredClone(snap));
		setDocVersion((v) => v + 1);
		setConflict(null);
		setSlugError(null);
		setMissingKeys([]);
	}, [loadedEntry, entryKey, hasBody, justCreatedId]);

	const dirty = baseDraft !== null && draft !== null && isDraftDirty(baseDraft, draft);
	const saveStatus: "saving" | "unsaved" | "saved" = isSaving ? "saving" : dirty ? "unsaved" : "saved";

	const applySavedEntry = useCallback(
		(nextEntry: Entry, replaceDraft: boolean) => {
			const nextBase = draftFromEntry(nextEntry, hasBody);
			savedEntryRef.current = nextEntry;
			baseDraftRef.current = nextBase;
			setSavedEntry(nextEntry);
			setBaseDraft(nextBase);
			if (replaceDraft) {
				draftRef.current = structuredClone(nextBase);
				setDraft(structuredClone(nextBase));
				setDocVersion((v) => v + 1);
			}
			setSlugError(null);
			void queryClient.invalidateQueries({ queryKey: entryQueries.all });
		},
		[hasBody, queryClient],
	);

	const runSingleSave = useCallback(
		async (overrideExpected?: Date): Promise<Entry | null> => {
			const currentEntry = savedEntryRef.current;
			const currentDraft = draftRef.current;
			if (!currentEntry || !currentDraft) return null;

			if (currentEntry.id === NEW_ENTRY) {
				try {
					const created = await client.entries.create({
						collection: collectionKey,
						locale: currentEntry.locale,
						slug: currentDraft.slug,
						folder_id: currentDraft.folder_id,
						fields: currentDraft.fields,
						...(hasBody ? { body: currentDraft.body } : {}),
					});
					setJustCreatedId(created.id);
					applySavedEntry(created, false);
					onCreated(created.id, created.locale);
					return created;
				} catch (error) {
					if (error instanceof AdminClientError && error.code === "CONFLICT") {
						setSlugError(m.editor.validationSlugDuplicate);
						onOpenSettings();
						pushToast(m.editor.validationSlugDuplicate, "danger");
						return null;
					}
					pushToast(errorMessage(m, error), "danger");
					return null;
				}
			}

			const expectedAt = overrideExpected ?? currentEntry.updated_at;
			try {
				const result = await client.entries.update({
					id: currentEntry.id,
					locale: currentEntry.locale,
					slug: currentDraft.slug,
					folder_id: currentDraft.folder_id,
					fields: currentDraft.fields,
					...(hasBody ? { body: currentDraft.body } : {}),
					expected_updated_at: expectedAt.toISOString(),
				});
				if (Array.isArray(result)) return currentEntry;
				applySavedEntry(result, false);
				return result;
			} catch (error) {
				if (error instanceof AdminClientError && error.code === "CONFLICT") {
					try {
						const latest = await client.entries.get({
							id: currentEntry.id,
							locale: currentEntry.locale,
							draft: true,
						});
						if (latest.updated_at.getTime() === expectedAt.getTime()) {
							setSlugError(m.editor.validationSlugDuplicate);
							onOpenSettings();
							pushToast(m.editor.validationSlugDuplicate, "danger");
							return null;
						}
						if (collection) {
							setConflict({
								latestEntry: latest,
								diff: diffConflict(currentDraft, draftFromEntry(latest, hasBody), collection),
							});
						}
						return null;
					} catch {
						pushToast(errorMessage(m, error), "danger");
						return null;
					}
				}
				pushToast(errorMessage(m, error), "danger");
				return null;
			}
		},
		[applySavedEntry, client, collection, collectionKey, hasBody, m, onCreated, onOpenSettings, pushToast],
	);

	const saveNow = useCallback(
		async (overrideExpected?: Date): Promise<Entry | null> => {
			if (autosaveTimerRef.current) {
				clearTimeout(autosaveTimerRef.current);
				autosaveTimerRef.current = null;
			}
			if (inFlightRef.current) {
				followUpRef.current = true;
				return inFlightRef.current;
			}
			const execute = async (): Promise<Entry | null> => {
				setIsSaving(true);
				try {
					let last = await runSingleSave(overrideExpected);
					while (followUpRef.current && last !== null) {
						followUpRef.current = false;
						const curBase = baseDraftRef.current;
						const curDraft = draftRef.current;
						if (curBase && curDraft && isDraftDirty(curBase, curDraft)) {
							last = await runSingleSave();
						}
					}
					return last;
				} finally {
					followUpRef.current = false;
					inFlightRef.current = null;
					setIsSaving(false);
				}
			};
			const promise = execute();
			inFlightRef.current = promise;
			return promise;
		},
		[runSingleSave],
	);

	// 디바운스 자동 저장
	useEffect(() => {
		if (editTick === 0 || !dirty || readOnly || isSaving || conflict !== null) return;
		const timer = setTimeout(() => {
			void saveNow();
		}, autosaveDelayMs);
		autosaveTimerRef.current = timer;
		return () => {
			clearTimeout(timer);
			if (autosaveTimerRef.current === timer) autosaveTimerRef.current = null;
		};
	}, [editTick, dirty, readOnly, isSaving, conflict, autosaveDelayMs, saveNow]);

	// Cmd/Ctrl+S 즉시 저장
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
				event.preventDefault();
				if (!readOnly && conflict === null) void saveNow();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [readOnly, conflict, saveNow]);

	// 브라우저 창 닫기 / 새로고침 이탈 경고
	useEffect(() => {
		if (!dirty) return;
		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			event.preventDefault();
		};
		window.addEventListener("beforeunload", onBeforeUnload);
		return () => window.removeEventListener("beforeunload", onBeforeUnload);
	}, [dirty]);

	const updateDraft = useCallback((updater: (prev: EditorDraft) => EditorDraft) => {
		setDraft((prev) => {
			if (!prev) return prev;
			const next = updater(prev);
			draftRef.current = next;
			return next;
		});
		setEditTick((tick) => tick + 1);
		setSlugError(null);
		setMissingKeys([]);
	}, []);

	const loadLatest = useCallback(() => {
		if (!conflict) return;
		applySavedEntry(conflict.latestEntry, true);
		setConflict(null);
		pushToast(m.editor.conflict.resolved);
	}, [applySavedEntry, conflict, m.editor.conflict.resolved, pushToast]);

	const keepMine = useCallback(async () => {
		if (!conflict) return;
		const saved = await saveNow(conflict.latestEntry.updated_at);
		if (saved) {
			setConflict(null);
			pushToast(m.editor.conflict.resolved);
		}
	}, [conflict, m.editor.conflict.resolved, pushToast, saveNow]);

	return {
		savedEntry,
		draft,
		docVersion,
		dirty,
		saveStatus,
		isSaving,
		conflict,
		setConflict,
		slugError,
		missingKeys,
		setMissingKeys,
		toast,
		dismissToast: () => setToast(null),
		pushToast,
		justCreatedId,
		applySavedEntry,
		saveNow,
		updateDraft,
		setBody: (body: Doc) => updateDraft((prev) => ({ ...prev, body })),
		loadLatest,
		keepMine,
	};
}
