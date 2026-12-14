import {
	Banner,
	Button,
	EditorTopbar,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	ScrollArea,
	SplitButton,
	StatusDot,
	Textarea,
	ToggleButton,
} from "@monti-cms/ui";
import { Check, ChevronDown, Eye, PanelRight } from "lucide-react";
import { useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { folderPath } from "../../../entities/folder/model/tree.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { ReadingDoc } from "../../../shared/ui/reading-doc.tsx";
import { BodyEditor } from "./body-editor.tsx";
import { EditorDialogs, EditorFallbackState } from "./editor-states.tsx";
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
	const [version, setVersion] = useState<"draft" | "published">("draft");
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
	const [justCreatedId, setJustCreatedId] = useState<string | null>(null);

	const data = useEditorData({
		collectionKey,
		entryId: id,
		locale,
		templateId: template,
		folderId: folder,
		version,
		justCreatedId,
	});

	const isPublishedView = version === "published";
	const entryKey = `${collectionKey}:${id}:${locale ?? ""}:${template ?? ""}:${folder ?? ""}`;

	const save = useEditorSave({
		collectionKey,
		collection: data.collection,
		hasBody: data.hasBody,
		loadedEntry: data.loadedEntry,
		entryKey,
		readOnly: isPublishedView,
		autosaveDelayMs,
		onCreated: (newId, newLocale) => {
			setJustCreatedId(newId);
			onOpenEntry({ id: newId, locale: newLocale, replace: true });
		},
		onOpenSettings: () => setSettingsOpen(true),
	});

	const actions = useEditorActions({
		collection: data.collection,
		hasBody: data.hasBody,
		savedEntry: save.savedEntry,
		draft: save.draft,
		dirty: save.dirty,
		saveNow: save.saveNow,
		applySavedEntry: save.applySavedEntry,
		setMissingKeys: save.setMissingKeys,
		pushToast: save.pushToast,
		onOpenSettings: () => setSettingsOpen(true),
		onSwitchToDraft: () => setVersion("draft"),
		onOpenEntry: (nextId, nextLocale) => onOpenEntry({ id: nextId, locale: nextLocale }),
		onBack,
		onPreview,
	});

	function handleBack() {
		if (save.dirty) setLeaveConfirmOpen(true);
		else onBack();
	}

	if (data.isLoading) return <EditorFallbackState kind="loading" onBack={onBack} onRetry={data.retryLoad} />;
	if (data.isNotFound) return <EditorFallbackState kind="notFound" onBack={onBack} onRetry={data.retryLoad} />;
	if (data.isError || !data.collection || !save.draft || !save.savedEntry) {
		return <EditorFallbackState kind="error" onBack={onBack} onRetry={data.retryLoad} />;
	}

	const currentTitle = String(save.draft.fields[data.titleKey] ?? "");
	const folderLabel = save.draft.folder_id
		? folderPath(data.folders, save.draft.folder_id)
				.map((item) => item.name)
				.join(" / ")
		: null;
	const saveLabel =
		save.saveStatus === "saving"
			? m.editor.saving
			: save.saveStatus === "unsaved"
				? m.editor.unsavedShort
				: m.editor.savedShort;
	const isPersisted = save.savedEntry.id !== NEW_ENTRY;
	const renderMedia = [...data.mediaById.values()].map((item) => ({
		id: item.id,
		url: item.url,
		width: item.width,
		height: item.height,
	}));

	const titleNode = (
		<span className="inline-flex min-w-0 items-center gap-1.5">
			{folderLabel ? <span className="flex-none font-medium text-muted">{folderLabel} /</span> : null}
			<span className="truncate">{currentTitle || m.list.untitled}</span>
		</span>
	);

	const metaNode = (
		<div className="flex items-center gap-2">
			<StatusDot status={actions.status} label={m.list.statusLabels[actions.status]} />
			{actions.hasPublished ? (
				<Menu
					trigger={
						<Button variant="quiet" size="sm" aria-label={m.editor.versionLabel}>
							{isPublishedView ? m.editor.version.published : m.editor.version.draft}
							<Icon icon={ChevronDown} size="sm" />
						</Button>
					}
				>
					<MenuItem onClick={() => setVersion("draft")}>{m.editor.version.draft}</MenuItem>
					<MenuItem onClick={() => setVersion("published")}>{m.editor.version.published}</MenuItem>
				</Menu>
			) : null}
		</div>
	);

	const actionsNode = (
		<>
			<output className="inline-flex items-center gap-1 text-muted text-type-label">
				{save.saveStatus === "saved" ? <Icon icon={Check} size="sm" /> : null}
				{saveLabel}
			</output>
			{onPreview ? (
				<Button
					variant="quiet"
					size="md"
					iconOnly
					disabled={actions.actionPending}
					aria-label={m.editor.preview}
					onClick={() => void actions.preview()}
				>
					<Icon icon={Eye} />
				</Button>
			) : null}
			{data.hasBody ? (
				<ToggleButton
					size="md"
					iconOnly
					pressed={settingsOpen}
					aria-label={m.editor.settings}
					onClick={() => setSettingsOpen((prev) => !prev)}
				>
					<Icon icon={PanelRight} />
				</ToggleButton>
			) : null}
			<SplitButton
				size="md"
				disabled={actions.actionPending}
				menuLabel={m.editor.publishMenu}
				onClick={() => void actions.publish()}
				menu={
					<>
						{actions.hasPublished ? (
							<MenuItem onClick={() => void actions.unpublish()}>{m.editor.more.unpublish}</MenuItem>
						) : null}
						{actions.status === "changed" ? (
							<MenuItem onClick={() => actions.setRevertConfirmOpen(true)}>{m.editor.revertPublished}</MenuItem>
						) : null}
						{actions.hasPublished ? <MenuSeparator /> : null}
						<MenuItem onClick={() => void actions.duplicate()}>{m.editor.more.duplicate}</MenuItem>
						{isPersisted ? (
							<MenuItem danger onClick={actions.requestTrash}>
								{m.editor.more.toTrash}
							</MenuItem>
						) : null}
					</>
				}
			>
				{actions.status === "changed" ? m.editor.publishChanged : m.editor.publish}
			</SplitButton>
		</>
	);

	return (
		<div className="relative flex h-full gap-2 overflow-hidden bg-surface-0 p-2">
			<section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl border border-border bg-surface-1 shadow-card">
				<div className="border-divider border-b">
					<EditorTopbar
						onBack={handleBack}
						backLabel={m.editor.back}
						title={titleNode}
						meta={metaNode}
						actions={actionsNode}
					/>
				</div>
				<ScrollArea>
					{isPublishedView ? (
						<div className="flex justify-center px-8 py-8">
							<div className="flex w-full max-w-2xl flex-col gap-5">
								<Banner>{m.editor.publishedReadonlyNote}</Banner>
								{data.isPublishedLoading || !data.publishedEntry ? (
									<div className="py-12 text-center text-muted text-type-body">{m.list.loading}</div>
								) : data.hasBody ? (
									<>
										<h1 className="m-0 text-ink text-type-prose-h1">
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
									value={currentTitle}
									placeholder={m.editor.titlePlaceholder}
									aria-label={m.editor.title}
									onChange={(event) =>
										save.updateDraft((prev) => ({
											...prev,
											fields: { ...prev.fields, [data.titleKey]: event.target.value },
										}))
									}
								/>
								<BodyEditor
									doc={save.draft.body ?? { blocks: [] }}
									docVersion={save.docVersion}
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
					slug={save.draft.slug}
					folderId={save.draft.folder_id}
					fields={save.draft.fields}
					omitFieldKey={data.titleKey}
					missingKeys={save.missingKeys}
					slugError={save.slugError}
					folders={data.folders}
					relationsByCollection={data.relationsByCollection}
					mediaById={data.mediaById}
					disabled={isPublishedView}
					onSlugChange={(next) => save.updateDraft((prev) => ({ ...prev, slug: next }))}
					onFolderChange={(next) => save.updateDraft((prev) => ({ ...prev, folder_id: next }))}
					onFieldChange={(key, value) =>
						save.updateDraft((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } }))
					}
					onClose={() => setSettingsOpen(false)}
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
