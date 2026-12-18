import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { entryHasPublished } from "../../../entities/entry/model/entry.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { EditorDraft } from "../model/editor-model.ts";
import { isBusy, isDirty, isNewEntry } from "../model/editor-session.ts";
import type { EditorSession } from "./editor-session.ts";
import type { EditorDialogsProps } from "./editor-states.tsx";
import type { LeaveCheck, LeaveGuard } from "./leave-guard.ts";
import { type EditorToast, noticeText } from "./notice-text.ts";
import { useEditorData } from "./use-editor-data.ts";
import { useEditorSession } from "./use-editor-session.ts";
import { useRelationCreate } from "./use-relation-create.ts";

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
	/** 라우터가 이동하기 전에 이 편집기에 나가도 되는지 묻게 등록하는 곳. */
	leaveGuard?: LeaveGuard;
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
	leaveGuard,
	adopt,
	pushToast,
}: UseEditorControllerInput) {
	const m = useMessages();
	const [version, setVersionState] = useState<"draft" | "published">("draft");
	const [unpublishConfirmOpen, setUnpublishConfirmOpen] = useState(false);
	const [revertConfirmOpen, setRevertConfirmOpen] = useState(false);
	const [trashConfirmOpen, setTrashConfirmOpen] = useState(false);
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
				onOpenEntry({ id: entry.id, locale: entry.locale, replace: true });
			},
			openSettings: onOpenSettings,
			notice: (notice, current) => {
				if (data.collection) pushToast(noticeText(m, notice, data.collection, current.draft));
			},
		},
	});

	const leave = useLeaveCheck(session);
	useEffect(() => (leave.check && leaveGuard ? leaveGuard.watch(leave.check) : undefined), [leaveGuard, leave.check]);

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
		if (!leave.check?.losesWork()) return onBack();
		void leave.check.confirmLeave().then((ok) => {
			if (ok) onBack();
		});
	};

	// 휴지통으로 보낸 세션은 버려졌으므로 목록으로 가는 이동을 막지 않는다.
	const executeTrash = async () => {
		if (!(await session?.trash())) return;
		setTrashConfirmOpen(false);
		onBack();
	};

	const busy = state !== null && isBusy(state);
	const status = state ? (state.entry.locales[state.entry.locale] ?? "draft") : "draft";

	const dialogProps: EditorDialogsProps = {
		collection: data.collection,
		conflict: state?.conflict ?? null,
		isSaving: state?.sending ?? false,
		actionPending: busy,
		leaveOpen: leave.open,
		leaveNote: leave.unsaved ? m.editor.leaveNote : m.editor.upload.leaveNote,
		unpublishOpen: unpublishConfirmOpen,
		revertOpen: revertConfirmOpen,
		trashOpen: trashConfirmOpen,
		onConflictOpenChange: (open) => {
			if (!open) session?.closeConflict();
		},
		onLoadLatest: () => session?.loadLatest(),
		onKeepMine: () => void session?.keepMine(),
		onLeaveOpenChange: (open) => {
			if (!open) leave.answer(false);
		},
		onConfirmLeave: () => leave.answer(true),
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

	// 관계 글은 만드는 순간 편집 중인 글의 언어로 만든다.
	const relationLocale = useCallback(
		() => session?.getState().entry.locale ?? data.schema?.locales[0] ?? "ko",
		[data.schema, session],
	);
	const relation = useRelationCreate({ schema: data.schema, locale: relationLocale, pushToast });

	const edit = (update: (draft: EditorDraft) => EditorDraft) => session?.edit(update);

	const formProps = {
		titleKey: data.titleKey,
		missingKeys: isPublishedView ? [] : (state?.missing ?? []),
		slugError: !isPublishedView && state?.slugTaken ? m.editor.validationSlugDuplicate : null,
		relationsByCollection: data.relationsByCollection,
		creatableCollections,
		creatingRelation: relation.creating,
		onCreateRelation: isPublishedView ? undefined : relation.create,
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

/**
 * 이 편집기의 나가기 확인. 라우터와 `글 목록` 단추가 같은 창 하나로 묻는다.
 * 창이 어떻게 닫히든(취소 · Esc · 나가기 · 화면이 사라짐) 기다리는 답을 푼다.
 * 묻는 이유(`unsaved`)는 창을 열 때 한 번 정한다. 창이 떠 있는 동안 자동 저장이 끝나도, 닫히는 동안에도 바뀌지 않는다.
 */
function useLeaveCheck(session: EditorSession | null) {
	const [open, setOpen] = useState(false);
	const [unsaved, setUnsaved] = useState(false);
	const waiting = useRef<{ promise: Promise<boolean>; resolve: (leave: boolean) => void } | null>(null);
	useEffect(() => () => waiting.current?.resolve(false), []);

	const check = useMemo<LeaveCheck | null>(() => {
		if (!session) return null;
		return {
			losesWork: () => session.losesWork(),
			confirmLeave: () => {
				if (!session.losesWork()) return Promise.resolve(true);
				if (!waiting.current) {
					let resolve: (leave: boolean) => void = () => undefined;
					const promise = new Promise<boolean>((done) => {
						resolve = done;
					});
					waiting.current = { promise, resolve };
					setUnsaved(isDirty(session.getState()));
					setOpen(true);
				}
				return waiting.current.promise;
			},
		};
	}, [session]);

	const answer = (leave: boolean) => {
		setOpen(false);
		if (leave) session?.discard();
		const pending = waiting.current;
		waiting.current = null;
		pending?.resolve(leave);
	};
	return { check, answer, open, unsaved };
}
