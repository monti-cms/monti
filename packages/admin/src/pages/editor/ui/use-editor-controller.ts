import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { entryHasPublished } from "../../../entities/entry/model/entry.ts";
import { usePluginApi } from "../../../entities/plugin/api/plugin-api.ts";
import { notifyEditorSessionEnd, notifyEntryCreated } from "../../../entities/plugin/model/entry-created.ts";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import type {
	CaptureOwnSave,
	CapturePublicationDeselect,
	PublicationReview,
} from "../../../shared/api/publication-review.ts";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { EditorDraft } from "../model/editor-model.ts";
import { isBusy, isNewEntry } from "../model/editor-session.ts";
import { createPreviewTabs } from "../model/preview-tabs.ts";
import type { EditorDialogsProps } from "./editor-states.tsx";
import type { LeaveGuard } from "./leave-guard.ts";
import { type EditorToast, noticeText } from "./notice-text.ts";
import { useEditorData } from "./use-editor-data.ts";
import { useEditorSession } from "./use-editor-session.ts";
import { useLeaveCheck } from "./use-leave-check.ts";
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
	onPreview?: (entry: Entry, tab: Window | null) => void;
	reservePreviewTab?: () => Window | null;
	/** 라우터가 이동하기 전에 이 편집기에 나가도 되는지 묻게 등록하는 곳. */
	leaveGuard?: LeaveGuard;
	captureOwnSave?: CaptureOwnSave;
	capturePublicationDeselect?: CapturePublicationDeselect;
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
	reservePreviewTab,
	leaveGuard,
	captureOwnSave,
	capturePublicationDeselect,
	adopt,
	pushToast,
}: UseEditorControllerInput) {
	const m = useMessages();
	const copy = usePublishCopy();
	const [version, setVersionState] = useState<"draft" | "published">("draft");
	const [unpublishReview, setUnpublishReview] = useState<PublicationReview | null>(null);
	const [revertConfirmOpen, setRevertConfirmOpen] = useState(false);
	const [trashConfirmOpen, setTrashConfirmOpen] = useState(false);
	const isPublishedView = version === "published";
	const plugins = usePlugins();
	const pluginApi = usePluginApi();
	// 이 훅은 글 하나를 여는 동안 산다(`useSessionKey`). 새 글이 글이 되어도 이어지고, 다른 글을 열면 새로 마운트되어 바뀐다.
	const [editorSessionId] = useState(() => crypto.randomUUID());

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
		detailQueryKey: data.detailQueryKey,
		autosaveDelayMs,
		handlers: {
			captureOwnSave,
			capturePublicationDeselect,
			created: (entry) => {
				adopt(entry);
				onOpenEntry({ id: entry.id, locale: entry.locale, replace: true });
			},
			entryCreated: ({ collection, id: entryId }) =>
				notifyEntryCreated(plugins, pluginApi, { collection, entryId, editorSessionId }),
			ended: () => notifyEditorSessionEnd(plugins, pluginApi, { editorSessionId }),
			openSettings: onOpenSettings,
			notice: (notice, current) => {
				if (data.collection) pushToast(noticeText(m, copy, notice, data.collection, current.draft));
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
		unpublishOpen: unpublishReview !== null,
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
		onUnpublishOpenChange: (open) => {
			if (!open) setUnpublishReview(null);
		},
		onConfirmUnpublish: async () => {
			if (!unpublishReview || busy) return;
			setUnpublishReview(null);
			if (await session?.unpublish(unpublishReview)) showDraft();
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
		onUnpublish: () => {
			if (session) setUnpublishReview(session.reviewPublication());
		},
		onRequestRevert: () => setRevertConfirmOpen(true),
		onDuplicate: async () => {
			const duplicated = await session?.duplicate();
			if (!duplicated) return;
			onOpenEntry({ id: duplicated.id, locale: duplicated.locale });
		},
		onRequestTrash: () => {
			if (!state || busy || isNewEntry(state)) return;
			if (entryHasPublished(state.entry)) setTrashConfirmOpen(true);
			else void executeTrash();
		},
	};

	const [previewTabs] = useState(createPreviewTabs);
	// 화면이 사라지는 그 자리에서 닫는다. `useEffect`의 정리는 그 뒤에 돌아, 사이에 온 저장 응답이 탭을 옮길 수 있다.
	useLayoutEffect(() => previewTabs.closeAll, [previewTabs]);
	const preview = async () => {
		if (!onPreview) return;
		// 저장을 기다린 뒤에 열면 브라우저가 누른 일과 이어 보지 못해 새 탭을 막는다. 누른 자리에서 먼저 연다.
		const tab = reservePreviewTab?.() ?? null;
		try {
			await previewTabs.show(
				tab,
				async () => session?.preview(),
				(entry) => onPreview(entry, tab),
			);
		} catch (error) {
			pushToast({ message: errorMessage(m, error), tone: "danger" });
		}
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
		schema: data.schema,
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
		editorSessionId,
		version,
		setVersion,
		showDraft,
		isPublishedView,
		data,
		session,
		state,
		edit,
		preview,
		requestBack,
		leaveCheck: leave.check,
		actionPending: busy,
		formProps,
		publishProps,
		dialogProps,
	};
}
