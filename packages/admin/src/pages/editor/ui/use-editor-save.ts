import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Collection, Doc, Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { draftFromEntry, type EditorDraft, isDraftDirty } from "../model/editor-model.ts";
import { type ConflictState, executeSaveRequest } from "./editor-save-request.ts";

export interface EditorToast {
	id: number;
	message: string;
	tone: "neutral" | "danger";
}

export interface UseEditorSaveInput {
	collectionKey: string;
	collection: Collection | undefined;
	hasBody: boolean;
	loadedEntry: Entry | undefined;
	entryKey: string;
	readOnly: boolean;
	pauseAutosave?: boolean;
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
	pauseAutosave = false,
	autosaveDelayMs,
	onCreated,
	onOpenSettings,
}: UseEditorSaveInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();

	const [initializedKey, setInitializedKey] = useState<string | null>(null);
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

	const initKeyRef = useRef<string | null>(null);
	const epochRef = useRef(0);
	const savedEntryRef = useRef<Entry | null>(null);
	const baseDraftRef = useRef<EditorDraft | null>(null);
	const draftRef = useRef<EditorDraft | null>(null);
	const editTickRef = useRef(0);
	const lastAttemptedTickRef = useRef(0);
	const inFlightRef = useRef<Promise<Entry | null> | null>(null);
	const followUpRef = useRef(false);
	const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	savedEntryRef.current = savedEntry;
	baseDraftRef.current = baseDraft;
	draftRef.current = draft;
	editTickRef.current = editTick;

	const pushToast = useCallback((message: string, tone: "neutral" | "danger" = "neutral") => {
		setToast({ id: Date.now() + Math.random(), message, tone });
	}, []);

	useEffect(() => {
		if (!toast) return;
		const timer = setTimeout(() => setToast(null), toast.tone === "danger" ? 6000 : 3500);
		return () => clearTimeout(timer);
	}, [toast]);

	useEffect(() => {
		return () => {
			epochRef.current += 1;
		};
	}, []);

	useEffect(() => {
		if (!loadedEntry || initKeyRef.current === entryKey) return;
		initKeyRef.current = entryKey;
		epochRef.current += 1;
		inFlightRef.current = null;
		followUpRef.current = false;
		setIsSaving(false);
		setInitializedKey(entryKey);
		const snap = draftFromEntry(loadedEntry, hasBody);
		setSavedEntry(loadedEntry);
		setBaseDraft(snap);
		setDraft(structuredClone(snap));
		setDocVersion((v) => v + 1);
		setEditTick(0);
		lastAttemptedTickRef.current = 0;
		setConflict(null);
		setSlugError(null);
		setMissingKeys([]);
	}, [loadedEntry, entryKey, hasBody]);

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
			const epoch = epochRef.current;
			lastAttemptedTickRef.current = editTickRef.current;

			const outcome = await executeSaveRequest({
				client,
				collectionKey,
				collection,
				hasBody,
				currentEntry,
				currentDraft,
				overrideExpected,
			});
			if (epochRef.current !== epoch) return null;

			if (outcome.kind === "created") {
				const createdKey = `${collectionKey}:${outcome.entry.id}:${outcome.entry.locale}::`;
				queryClient.setQueryData(
					entryQueries.detail(client, outcome.entry.id, outcome.entry.locale).queryKey,
					outcome.entry,
				);
				initKeyRef.current = createdKey;
				setInitializedKey(createdKey);
				applySavedEntry(outcome.entry, false);
				onCreated(outcome.entry.id, outcome.entry.locale);
				return outcome.entry;
			}
			if (outcome.kind === "updated") {
				applySavedEntry(outcome.entry, false);
				return outcome.entry;
			}
			if (outcome.kind === "slugConflict") {
				setSlugError(m.editor.validationSlugDuplicate);
				onOpenSettings();
				pushToast(m.editor.validationSlugDuplicate, "danger");
				return null;
			}
			if (outcome.kind === "staleConflict") {
				setConflict(outcome.conflict);
				return null;
			}
			pushToast(errorMessage(m, outcome.error), "danger");
			return null;
		},
		[applySavedEntry, client, collection, collectionKey, hasBody, m, onCreated, onOpenSettings, pushToast, queryClient],
	);

	const clearAutosaveTimer = useCallback(() => {
		if (autosaveTimerRef.current) {
			clearTimeout(autosaveTimerRef.current);
			autosaveTimerRef.current = null;
		}
	}, []);

	const waitForIdleSave = useCallback(async () => {
		clearAutosaveTimer();
		if (inFlightRef.current) await inFlightRef.current;
	}, [clearAutosaveTimer]);

	const saveNow = useCallback(
		async (overrideExpected?: Date): Promise<Entry | null> => {
			clearAutosaveTimer();
			if (inFlightRef.current) {
				followUpRef.current = true;
				return inFlightRef.current;
			}
			const runEpoch = epochRef.current;
			const execute = async (): Promise<Entry | null> => {
				setIsSaving(true);
				try {
					let last = await runSingleSave(overrideExpected);
					while (followUpRef.current && epochRef.current === runEpoch) {
						followUpRef.current = false;
						const curBase = baseDraftRef.current;
						const curDraft = draftRef.current;
						if (last === null && editTickRef.current <= lastAttemptedTickRef.current) break;
						if (curBase && curDraft && isDraftDirty(curBase, curDraft)) last = await runSingleSave();
					}
					return last;
				} finally {
					if (epochRef.current === runEpoch) {
						followUpRef.current = false;
						inFlightRef.current = null;
						setIsSaving(false);
					}
				}
			};
			const promise = execute();
			inFlightRef.current = promise;
			return promise;
		},
		[clearAutosaveTimer, runSingleSave],
	);

	// 디바운스 자동 저장: 새 편집(editTick > lastAttempted)이 있을 때만 예약해 실패 후 무한 재시도를 막는다.
	useEffect(() => {
		if (editTick <= lastAttemptedTickRef.current || !dirty || readOnly || pauseAutosave || conflict !== null) return;
		const timer = setTimeout(() => void saveNow(), autosaveDelayMs);
		autosaveTimerRef.current = timer;
		return () => {
			clearTimeout(timer);
			if (autosaveTimerRef.current === timer) autosaveTimerRef.current = null;
		};
	}, [editTick, dirty, readOnly, pauseAutosave, conflict, autosaveDelayMs, saveNow]);

	// Cmd/Ctrl+S 즉시 저장 (한글 입력 상태에서도 event.code로 감지)
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && (event.code === "KeyS" || event.key.toLowerCase() === "s")) {
				event.preventDefault();
				if (!readOnly && conflict === null) void saveNow();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [readOnly, conflict, saveNow]);

	useEffect(() => {
		if (!dirty) return;
		const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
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

	return {
		initializedKey,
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
		pushToast,
		applySavedEntry,
		saveNow,
		waitForIdleSave,
		updateDraft,
		setBody: (body: Doc) => updateDraft((prev) => ({ ...prev, body })),
		loadLatest: () => {
			if (!conflict) return;
			applySavedEntry(conflict.latestEntry, true);
			setConflict(null);
			pushToast(m.editor.conflict.resolved);
		},
		keepMine: async () => {
			if (!conflict) return;
			const saved = await saveNow(conflict.latestEntry.updated_at);
			if (saved) {
				setConflict(null);
				pushToast(m.editor.conflict.resolved);
			}
		},
	};
}
