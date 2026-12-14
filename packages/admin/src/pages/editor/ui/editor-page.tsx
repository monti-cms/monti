import { Banner, Button, ScrollArea, Textarea } from "@monti-cms/ui";
import { useRef, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { folderPath } from "../../../entities/folder/model/tree.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { ReadingDoc } from "../../../shared/ui/reading-doc.tsx";
import { BodyEditor, type BodyEditorHandle } from "./body-editor.tsx";
import { EditorDialogs, EditorFallbackState } from "./editor-states.tsx";
import { EditorHeaderBar } from "./editor-topbar-controls.tsx";
import { EntryMetadataForm, SettingsPanel } from "./settings-panel.tsx";
import { useEditorActions } from "./use-editor-actions.ts";
import { useEditorData } from "./use-editor-data.ts";
import { useEditorSave } from "./use-editor-save.ts";

export interface EditorPageProps {
	collection: string;
	id: string;
	locale?: string;
	template?: string;
	folder?: string;
	/** 자동 저장 디바운스 대기 시간(ms). 기본 1200ms. */
	autosaveDelayMs?: number;
	onBack: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	/** 호스트 블로그의 실제 미리보기 연결. 있을 때만 상단 미리보기 버튼이 보인다. */
	onPreview?: (entry: Entry) => void;
}

/** 글 편집 화면(슬라이스 1: 기본 편집 · 스키마 필드 · 저장 · 발행 · 충돌). */
export function EditorPage({
	collection: collectionKey,
	id,
	locale,
	template,
	folder,
	autosaveDelayMs = 1200,
	onBack,
	onOpenEntry,
	onPreview,
}: EditorPageProps) {
	const m = useMessages();
	const [versionState, setVersionState] = useState<{ key: string; mode: "draft" | "published" }>({
		key: "",
		mode: "draft",
	});
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
	const bodyEditorRef = useRef<BodyEditorHandle | null>(null);
	const settingsButtonRef = useRef<HTMLButtonElement | null>(null);

	const entryKey = `${collectionKey}:${id}:${locale ?? ""}:${template ?? ""}:${folder ?? ""}`;
	const versionKey = `${collectionKey}:${id}`;
	const version: "draft" | "published" = versionState.key === versionKey ? versionState.mode : "draft";
	const setVersion = (mode: "draft" | "published") => setVersionState({ key: versionKey, mode });

	const data = useEditorData({
		collectionKey,
		entryId: id,
		locale,
		templateId: template,
		folderId: folder,
		version,
	});

	const isPublishedView = version === "published";

	const save = useEditorSave({
		collectionKey,
		collection: data.collection,
		hasBody: data.hasBody,
		loadedEntry: data.loadedEntry,
		entryKey,
		readOnly: isPublishedView,
		autosaveDelayMs,
		onCreated: (newId, newLocale) => onOpenEntry({ id: newId, locale: newLocale, replace: true }),
		onOpenSettings: () => setSettingsOpen(true),
	});

	const actions = useEditorActions({
		collection: data.collection,
		hasBody: data.hasBody,
		savedEntry: save.savedEntry,
		draft: save.draft,
		dirty: save.dirty,
		saveNow: save.saveNow,
		waitForIdleSave: save.waitForIdleSave,
		applySavedEntry: save.applySavedEntry,
		setMissingKeys: save.setMissingKeys,
		pushToast: save.pushToast,
		onOpenSettings: () => setSettingsOpen(true),
		onSwitchToDraft: () => setVersion("draft"),
		onOpenEntry: (nextId, nextLocale) => onOpenEntry({ id: nextId, locale: nextLocale }),
		onBack,
		onPreview,
	});

	if (data.isNotFound) return <EditorFallbackState kind="notFound" onBack={onBack} onRetry={data.retryLoad} />;
	if (data.isError) return <EditorFallbackState kind="error" onBack={onBack} onRetry={data.retryLoad} />;
	if (data.isLoading || !data.collection || !save.draft || !save.savedEntry) {
		return <EditorFallbackState kind="loading" onBack={onBack} onRetry={data.retryLoad} />;
	}

	const currentTitle = String(save.draft.fields[data.titleKey] ?? "");
	const folderLabel = save.draft.folder_id
		? folderPath(data.folders, save.draft.folder_id)
				.map((item) => item.name)
				.join(" / ")
		: null;
	const isPersisted = save.savedEntry.id !== NEW_ENTRY;
	const renderMedia = [...data.mediaById.values()].map((item) => ({
		id: item.id,
		url: item.url,
		width: item.width,
		height: item.height,
	}));

	const panelSource = isPublishedView && data.publishedEntry ? data.publishedEntry : save.draft;

	function closeSettingsAndRestoreFocus() {
		setSettingsOpen(false);
		requestAnimationFrame(() => settingsButtonRef.current?.focus());
	}

	return (
		<div className="relative flex h-full gap-2 overflow-hidden bg-surface-0 p-2">
			<section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface-1 shadow-card">
				<EditorHeaderBar
					folderLabel={folderLabel}
					title={currentTitle}
					status={actions.status}
					hasPublished={actions.hasPublished}
					isPersisted={isPersisted}
					hasBody={data.hasBody}
					version={version}
					saveStatus={save.saveStatus}
					settingsOpen={settingsOpen}
					actionPending={actions.actionPending}
					hasPreview={Boolean(onPreview)}
					settingsButtonRef={settingsButtonRef}
					onBack={() => (save.dirty ? setLeaveConfirmOpen(true) : onBack())}
					onVersionChange={setVersion}
					onPreview={() => void actions.preview()}
					onToggleSettings={() => setSettingsOpen((prev) => !prev)}
					onPublish={() => void actions.publish()}
					onUnpublish={() => void actions.unpublish()}
					onRequestRevert={() => actions.setRevertConfirmOpen(true)}
					onDuplicate={() => void actions.duplicate()}
					onRequestTrash={actions.requestTrash}
				/>
				<ScrollArea>
					{isPublishedView ? (
						<div className="flex justify-center px-8 py-8">
							<div className="flex w-full max-w-2xl flex-col gap-5">
								<Banner>{m.editor.publishedReadonlyNote}</Banner>
								{data.isPublishedError ? (
									<div className="flex flex-col items-center gap-3 py-12">
										<p className="m-0 text-muted text-type-body">{m.editor.loadErrorTitle}</p>
										<Button variant="primary" size="md" onClick={data.retryPublished}>
											{m.list.retry}
										</Button>
									</div>
								) : data.isPublishedLoading || !data.publishedEntry ? (
									<output className="py-12 text-center text-muted text-type-body">{m.list.loading}</output>
								) : data.hasBody ? (
									<>
										<h1 className="m-0 break-keep text-ink text-type-prose-h1">
											{String(data.publishedEntry.fields[data.titleKey] ?? "") || m.list.untitled}
										</h1>
										{data.publishedEntry.body ? (
											<ReadingDoc doc={data.publishedEntry.body} media={renderMedia} />
										) : null}
									</>
								) : (
									<EntryMetadataForm
										collectionKey={collectionKey}
										collection={data.collection}
										slug={data.publishedEntry.slug}
										folderId={data.publishedEntry.folder_id}
										fields={data.publishedEntry.fields}
										missingKeys={[]}
										folders={data.folders}
										relationsByCollection={data.relationsByCollection}
										mediaById={data.mediaById}
										disabled
										onSlugChange={() => undefined}
										onFolderChange={() => undefined}
										onFieldChange={() => undefined}
									/>
								)}
							</div>
						</div>
					) : data.hasBody ? (
						<div className="flex justify-center px-8 py-12">
							<div className="flex w-full max-w-2xl flex-col gap-5">
								<Textarea
									variant="title"
									rows={1}
									autoFocus={id === NEW_ENTRY}
									value={currentTitle}
									placeholder={m.editor.titlePlaceholder}
									aria-label={m.editor.title}
									onKeyDown={(event) => {
										if (event.nativeEvent.isComposing || event.keyCode === 229) return;
										if (event.key === "Enter") {
											event.preventDefault();
											bodyEditorRef.current?.focusStart();
										}
									}}
									onChange={(event) => {
										const cleaned = event.target.value.replace(/\r?\n/g, " ");
										save.updateDraft((prev) => ({
											...prev,
											fields: { ...prev.fields, [data.titleKey]: cleaned },
										}));
									}}
								/>
								<BodyEditor
									doc={save.draft.body ?? { blocks: [] }}
									docVersion={save.docVersion}
									handleRef={bodyEditorRef}
									onChange={save.setBody}
								/>
							</div>
						</div>
					) : (
						<div className="flex justify-center px-8 py-10">
							<div className="flex w-full max-w-xl flex-col gap-4">
								<EntryMetadataForm
									collectionKey={collectionKey}
									collection={data.collection}
									slug={save.draft.slug}
									folderId={save.draft.folder_id}
									fields={save.draft.fields}
									missingKeys={save.missingKeys}
									slugError={save.slugError}
									folders={data.folders}
									relationsByCollection={data.relationsByCollection}
									mediaById={data.mediaById}
									onSlugChange={(next) => save.updateDraft((prev) => ({ ...prev, slug: next }))}
									onFolderChange={(next) => save.updateDraft((prev) => ({ ...prev, folder_id: next }))}
									onFieldChange={(key, value) =>
										save.updateDraft((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } }))
									}
								/>
							</div>
						</div>
					)}
				</ScrollArea>
			</section>

			{data.hasBody && settingsOpen ? (
				<SettingsPanel
					collectionKey={collectionKey}
					collection={data.collection}
					slug={panelSource.slug}
					folderId={panelSource.folder_id}
					fields={panelSource.fields}
					omitFieldKey={data.titleKey}
					missingKeys={isPublishedView ? [] : save.missingKeys}
					slugError={isPublishedView ? null : save.slugError}
					folders={data.folders}
					relationsByCollection={data.relationsByCollection}
					mediaById={data.mediaById}
					disabled={isPublishedView}
					onSlugChange={(next) => save.updateDraft((prev) => ({ ...prev, slug: next }))}
					onFolderChange={(next) => save.updateDraft((prev) => ({ ...prev, folder_id: next }))}
					onFieldChange={(key, value) =>
						save.updateDraft((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } }))
					}
					onClose={closeSettingsAndRestoreFocus}
				/>
			) : null}

			<EditorDialogs
				collection={data.collection}
				conflict={save.conflict}
				isSaving={save.isSaving}
				actionPending={actions.actionPending}
				leaveOpen={leaveConfirmOpen}
				revertOpen={actions.revertConfirmOpen}
				trashOpen={actions.trashConfirmOpen}
				toast={save.toast}
				onConflictOpenChange={(open) => {
					if (!open) save.setConflict(null);
				}}
				onLoadLatest={save.loadLatest}
				onKeepMine={() => void save.keepMine()}
				onLeaveOpenChange={setLeaveConfirmOpen}
				onConfirmLeave={() => {
					setLeaveConfirmOpen(false);
					onBack();
				}}
				onRevertOpenChange={actions.setRevertConfirmOpen}
				onConfirmRevert={() => void actions.confirmRevert()}
				onTrashOpenChange={actions.setTrashConfirmOpen}
				onConfirmTrash={() => void actions.executeTrash()}
			/>
		</div>
	);
}
